import { etiquetaHora, fechaLocal, instanteDesdeHoraLocal, minutoLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import { tramoDe } from "../../../domain/guion-bot/ficha-bot.js";
import type { ColaTareas } from "../../compartido/puertos/cola-tareas.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { AgendaEquipo, CitaEquipo } from "../puertos/agenda-equipo.js";
import type { DatosGuion } from "../puertos/datos-guion.js";
import type { DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import { reservaVigente } from "./armar-aviso.js";
import type { AvisosGuion } from "./avisos-guion.js";
import { ResponderGuion } from "./responder-guion.js";

export const TAREA_RESUMEN_DIA = "equipo-resumen-dia";
export const TAREA_PREGUNTA_LLEGADA = "equipo-pregunta-llegada";
/** El resumen sale a esta hora local de cada barbería. */
const HORA_RESUMEN = 8;
const MINUTOS_LLEGADA = 15;

export interface DatosResumenDia {
  barberiaId: string;
  fecha: string;
}

export interface DatosPreguntaLlegada {
  barberiaId: string;
  reservaId: string;
  inicio: string;
}

export interface DependenciasEquipoGuion {
  agenda: AgendaEquipo;
  directorio: DirectorioBarberias;
  reservas: ReservasCliente;
  avisos: AvisosGuion;
  datos: DatosGuion;
  cola: ColaTareas;
  reloj: Reloj;
  urlPanel?: string;
}

/** Mensajes del bot al equipo: el resumen de las 08:00 y el «¿llegó?» 15 minutos después de cada cita. */
export class EquipoGuion {
  private readonly guion = new ResponderGuion();

  constructor(private readonly d: DependenciasEquipoGuion) {}

  /** Corre cada pocos minutos: encola un resumen por barbería cuando allá son las 08:00 (una vez por día). */
  async revisarResumenes(): Promise<number> {
    const ahora = this.d.reloj.ahora();
    let encolados = 0;
    for (const id of await this.d.agenda.barberiasConWhatsapp()) {
      const barberia = await this.d.directorio.porId(id);
      if (!barberia?.phoneNumberId || barberia.ajustesWhatsapp?.funciones.avisarBarbero === false) continue;
      if (Math.floor(minutoLocal(ahora, barberia.zonaHoraria) / 60) !== HORA_RESUMEN) continue;
      const fecha = fechaLocal(ahora, barberia.zonaHoraria);
      await this.d.cola.encolar(TAREA_RESUMEN_DIA, { barberiaId: id, fecha } satisfies DatosResumenDia, { claveUnica: `${id}:${fecha}` });
      encolados++;
    }
    return encolados;
  }

  async enviarResumen({ barberiaId, fecha }: DatosResumenDia): Promise<number> {
    const barberia = await this.d.directorio.porId(barberiaId);
    if (!barberia?.phoneNumberId || fecha !== fechaLocal(this.d.reloj.ahora(), barberia.zonaHoraria)) return 0;
    const [contenido, { ficha }] = await Promise.all([this.d.datos.publicado(), this.d.datos.contexto(barberiaId)]);
    const desde = instanteDesdeHoraLocal(fecha, 0, barberia.zonaHoraria);
    const hasta = instanteDesdeHoraLocal(sumarDias(fecha, 1), 0, barberia.zonaHoraria);
    const tramo = tramoDe(ficha, fecha);
    let enviados = 0;
    for (const barbero of await this.d.agenda.barberosConWhatsapp(barberiaId)) {
      const citas = await this.d.agenda.citas(barberiaId, barbero.id, desde, hasta);
      const lineas = citas.map((c) => `• ${etiquetaHora(minutoLocal(c.inicio, barberia.zonaHoraria))} ${c.servicio}${c.cliente ? ` — ${c.cliente.split(/\s+/)[0]}` : ""}`);
      const valores = {
        "equipo.barbero": barbero.nombre.split(/\s+/)[0]!,
        "equipo.cantidad": citas.length === 1 ? "1 cita" : `${citas.length} citas`,
        "equipo.citas": lineas.join("\n"),
        "equipo.libre": tramo ? libres(citas, tramo, barberia.zonaHoraria) : null,
      };
      const mensaje = this.guion.equipo(contenido, "resumen_dia", citas.length ? "con_citas" : "sin_citas", valores, { urlPanel: this.d.urlPanel });
      if (!mensaje) continue;
      const enviado = await this.d.avisos.aEquipo(barberia, barbero.telefono, mensaje,
        ["Resumen del día", barbero.nombre, valores["equipo.cantidad"], lineas[0]?.slice(2) ?? "Sin citas"]).catch(() => false);
      if (enviado) enviados++;
    }
    return enviados;
  }

  /** Al crearse o moverse una cita: preguntar al barbero 15 minutos después del inicio. */
  async programarLlegada(barberiaId: string, reservaId: string): Promise<void> {
    const reserva = await this.d.reservas.obtener(barberiaId, reservaId);
    if (!reserva || !reservaVigente(reserva)) return;
    const inicio = reserva.inicio.toISOString();
    await this.d.cola.encolar(TAREA_PREGUNTA_LLEGADA, { barberiaId, reservaId, inicio } satisfies DatosPreguntaLlegada,
      { ejecutarEn: new Date(+reserva.inicio + MINUTOS_LLEGADA * 60_000), claveUnica: `${reservaId}@${inicio}` });
  }

  async preguntarLlegada({ barberiaId, reservaId, inicio }: DatosPreguntaLlegada): Promise<boolean> {
    const [barberia, reserva] = await Promise.all([this.d.directorio.porId(barberiaId), this.d.reservas.obtener(barberiaId, reservaId)]);
    // Una cita movida, cancelada o ya cerrada no pregunta.
    if (!barberia?.phoneNumberId || !reserva || !reservaVigente(reserva) || reserva.inicio.toISOString() !== inicio) return false;
    if (barberia.ajustesWhatsapp?.funciones.avisarBarbero === false) return false;
    const barbero = (await this.d.directorio.contactosEquipo(barberiaId, reserva.barberoId)).find((c) => c.rol === "barbero");
    if (!barbero) return false;
    const hora = etiquetaHora(minutoLocal(reserva.inicio, barberia.zonaHoraria));
    const cliente = reserva.nombreCliente?.split(/\s+/)[0] ?? "tu cliente";
    const mensaje = this.guion.equipo(await this.d.datos.publicado(), "llego_cliente", "pregunta",
      { "equipo.cliente": cliente, "cita.hora": hora, "cita.servicio": reserva.servicio }, { sufijo: `:${reservaId}` });
    if (!mensaje) return false;
    return this.d.avisos.aEquipo(barberia, barbero.telefono, mensaje, ["¿Llegó tu cliente?", cliente, reserva.servicio, hora]);
  }

  /** Texto de respuesta al barbero tras tocar «Sí, ya está aquí» o «No vino». */
  async respuestaLlegada(variante: "llego" | "no_vino"): Promise<string> {
    const m = this.guion.equipo(await this.d.datos.publicado(), "llego_cliente", variante, {});
    return m?.tipo === "texto" ? m.texto : variante === "llego" ? "Anotado." : "Anotado como «no vino».";
  }
}

/** Huecos de 30 minutos o más entre citas, dentro del horario del local: «11:00–12:30, 16:00–20:00». */
function libres(citas: CitaEquipo[], tramo: { abre: string; cierra: string }, zona: string): string | null {
  const aMin = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  let cursor = aMin(tramo.abre);
  const fin = aMin(tramo.cierra);
  const huecos: string[] = [];
  for (const c of citas) {
    const inicio = minutoLocal(c.inicio, zona);
    if (inicio - cursor >= 30) huecos.push(`${etiquetaHora(cursor)}–${etiquetaHora(inicio)}`);
    cursor = Math.max(cursor, minutoLocal(c.fin, zona));
  }
  if (fin - cursor >= 30) huecos.push(`${etiquetaHora(cursor)}–${etiquetaHora(fin)}`);
  return huecos.length ? huecos.slice(0, 4).join(", ") : null;
}
