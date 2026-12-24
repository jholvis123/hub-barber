import { fechaLocal, instanteDesdeHoraLocal, minutoLocal } from "../../../domain/compartido/zona-horaria.js";
import { enlacesRedes, leerFicha } from "../../../domain/guion-bot/ficha-bot.js";
import type { ColaTareas } from "../../compartido/puertos/cola-tareas.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { RenderizadorTarjetaRedes } from "../../tarjetas/puertos/renderizador-tarjeta-redes.js";
import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import { plantillasDe, type ConfigMensajeria } from "../puertos/config-mensajeria.js";
import type { BarberiaMensajeria, DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { ClientesRecordatorioRedes, FiltroRecordatorioRedes, InvitacionesRedes } from "../puertos/invitaciones-redes.js";
import type { RepositorioFichas } from "../puertos/repositorio-guion.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";

export const TAREA_RECORDATORIO_REDES = "redes-recordatorio-mes";
/** Llega el día 1 de cada mes, desde esta hora local de la barbería. */
export const HORA_RECORDATORIO_REDES = 10;
/** Id del botón «No recibir más» de la plantilla. */
export const BOTON_BAJA_REDES = "redes-baja";
/**
 * Lo que recibió algo de redes hace menos de esto no recibe el recordatorio. Menos de un mes corto (28 días):
 * así el del mes pasado nunca le impide el de este mes.
 */
const DIAS_SIN_REPETIR = 25;

export interface DatosRecordatorioRedes {
  barberiaId: string;
  /** "AAAA-MM" del mes en que se envía. */
  mes: string;
}

export interface ResumenRecordatorioRedes {
  activo: boolean;
  /** La barbería tiene la plantilla de Marketing aprobada y asociada. */
  plantillaLista: boolean;
  /** Tiene al menos una red cargada en la ficha. */
  conRedes: boolean;
  /** Cuántos clientes lo recibirían si se enviara ahora. */
  destinatarios: number;
  bajas: number;
  /** Próximo día 1, a las 10:00 locales. */
  proximoEnvio: string;
}

export interface DependenciasRecordatorioRedes {
  barberias: () => Promise<string[]>;
  directorio: Pick<DirectorioBarberias, "porId">;
  fichas: Pick<RepositorioFichas, "leer">;
  clientes: ClientesRecordatorioRedes;
  invitaciones: InvitacionesRedes;
  enviador: EnviadorMensajes;
  tarjeta: RenderizadorTarjetaRedes;
  cola: ColaTareas;
  reloj: Reloj;
  config: ConfigMensajeria;
}

/** «No te olvides de seguirnos en redes»: el día 1, a los clientes que no reservaron el mes pasado (plantilla de Marketing). */
export class RecordatorioRedes {
  constructor(private readonly d: DependenciasRecordatorioRedes) {}

  /** Corre cada pocos minutos: el día 1 de cada mes, desde las 10:00 locales, encola el envío de cada barbería. */
  async revisar(): Promise<number> {
    const ahora = this.d.reloj.ahora();
    let encolados = 0;
    for (const id of await this.d.barberias()) {
      const barberia = await this.d.directorio.porId(id);
      if (!barberia || !this.esMomento(barberia, ahora) || !await this.preparada(barberia)) continue;
      const mes = fechaLocal(ahora, barberia.zonaHoraria).slice(0, 7);
      await this.d.cola.encolar(TAREA_RECORDATORIO_REDES, { barberiaId: id, mes } satisfies DatosRecordatorioRedes,
        { claveUnica: `redes-mes:${id}:${mes}` });
      encolados++;
    }
    return encolados;
  }

  /** Envía el recordatorio del mes. Devuelve cuántos salieron. */
  async enviarMes({ barberiaId, mes }: DatosRecordatorioRedes): Promise<number> {
    const ahora = this.d.reloj.ahora();
    const barberia = await this.d.directorio.porId(barberiaId);
    // Una tarea vieja (el servidor estuvo caído días) no se envía fuera de su día.
    if (!barberia || !this.esMomento(barberia, ahora) || fechaLocal(ahora, barberia.zonaHoraria).slice(0, 7) !== mes) return 0;
    const preparada = await this.preparada(barberia);
    if (!preparada) return 0;
    const imagen = await this.d.tarjeta.renderizarRedes({
      nombreBarberia: barberia.nombre, colorPrimario: barberia.colorPrimario, redes: preparada.enlaces.map((e) => e.red),
    });
    let enviados = 0;
    for (const cliente of await this.d.clientes.candidatos(barberiaId, filtro(barberia, ahora))) {
      // Reclamar antes de enviar: si la tarea se repite, nadie recibe dos.
      if (!await this.d.invitaciones.reclamar(barberiaId, cliente.telefono, ahora, filtro(barberia, ahora).invitadoAntesDe)) continue;
      const mensaje = mensajeRecordatorio(preparada.plantilla, barberia, cliente.nombre, imagen);
      const enviado = await this.d.enviador.enviar(barberia, cliente.telefono, mensaje).catch(() => false);
      if (enviado) enviados++;
      else await this.d.invitaciones.liberar(barberiaId, cliente.telefono, ahora).catch(() => {});
    }
    return enviados;
  }

  /** El cliente tocó «No recibir más». */
  async darDeBaja(barberia: Pick<BarberiaMensajeria, "id">, telefono: string): Promise<MensajeSaliente> {
    await this.d.invitaciones.darDeBaja(barberia.id, telefono, this.d.reloj.ahora());
    return { tipo: "texto", texto: "Listo, no te enviaremos más mensajes sobre nuestras redes. Tus avisos de citas siguen igual." };
  }

  /** Para el panel del dueño. */
  async resumen(barberiaId: string): Promise<ResumenRecordatorioRedes | null> {
    const barberia = await this.d.directorio.porId(barberiaId);
    if (!barberia) return null;
    const ahora = this.d.reloj.ahora();
    const ficha = leerFicha((await this.d.fichas.leer(barberiaId))?.ficha);
    const { destinatarios, bajas } = await this.d.clientes.contar(barberiaId, filtro(barberia, ahora));
    return {
      activo: ficha.recordatorioRedes,
      plantillaLista: !!barberia.phoneNumberId && !!plantillasDe(barberia, this.d.config).redes,
      conRedes: enlacesRedes(ficha.redes).length > 0,
      destinatarios, bajas,
      proximoEnvio: proximoEnvio(barberia.zonaHoraria, ahora).toISOString(),
    };
  }

  private esMomento(barberia: BarberiaMensajeria, ahora: Date): boolean {
    return fechaLocal(ahora, barberia.zonaHoraria).endsWith("-01")
      && minutoLocal(ahora, barberia.zonaHoraria) >= HORA_RECORDATORIO_REDES * 60;
  }

  private async preparada(barberia: BarberiaMensajeria) {
    if (!barberia.phoneNumberId || barberia.ajustesWhatsapp?.funciones.avisarCliente === false) return null;
    const plantilla = plantillasDe(barberia, this.d.config);
    if (!plantilla.redes) return null;
    const ficha = leerFicha((await this.d.fichas.leer(barberia.id))?.ficha);
    const enlaces = enlacesRedes(ficha.redes);
    if (!ficha.recordatorioRedes || !enlaces.length) return null;
    return { plantilla: { nombre: plantilla.redes, idioma: plantilla.idioma }, enlaces };
  }
}

/** No reservó desde el día 1 del mes pasado (ni tiene cita próxima) y no recibió nada de redes hace poco. */
function filtro(barberia: Pick<BarberiaMensajeria, "zonaHoraria">, ahora: Date): FiltroRecordatorioRedes {
  const [anio, mes] = fechaLocal(ahora, barberia.zonaHoraria).split("-").map(Number) as [number, number];
  const pasado = mes === 1 ? `${anio - 1}-12-01` : `${anio}-${String(mes - 1).padStart(2, "0")}-01`;
  return {
    sinCitaDesde: instanteDesdeHoraLocal(pasado, 0, barberia.zonaHoraria),
    invitadoAntesDe: new Date(ahora.getTime() - DIAS_SIN_REPETIR * 86_400_000),
  };
}

function proximoEnvio(zona: string, ahora: Date): Date {
  const hoy = fechaLocal(ahora, zona);
  const [anio, mes] = hoy.split("-").map(Number) as [number, number];
  if (hoy.endsWith("-01") && minutoLocal(ahora, zona) < HORA_RECORDATORIO_REDES * 60) {
    return instanteDesdeHoraLocal(hoy, HORA_RECORDATORIO_REDES * 60, zona);
  }
  const siguiente = mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, "0")}-01`;
  return instanteDesdeHoraLocal(siguiente, HORA_RECORDATORIO_REDES * 60, zona);
}

export function mensajeRecordatorio(
  plantilla: { nombre: string; idioma: string }, barberia: Pick<BarberiaMensajeria, "nombre" | "slug">,
  nombreCliente: string | null, imagen: Uint8Array,
): MensajeSaliente {
  const nombre = nombreCliente?.trim().split(/\s+/)[0] || "de nuevo";
  const slug = encodeURIComponent(barberia.slug);
  return {
    tipo: "plantilla", ...plantilla, imagen,
    parametros: [nombre, barberia.nombre],
    // Mismo orden que BOTONES_REDES: «Ver nuestras redes», «Reservar cita», «No recibir más».
    botones: [{ tipo: "url", sufijo: `${slug}/redes` }, { tipo: "url", sufijo: slug }, { tipo: "respuesta", id: BOTON_BAJA_REDES }],
  };
}
