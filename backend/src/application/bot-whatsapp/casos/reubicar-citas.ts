import { ErrorConflicto, ErrorNoEncontrado, ErrorReglaNegocio, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { etiquetaHora, fechaLocal, instanteDesdeHoraLocal, minutoLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import { NOMBRE_DIA, diaFicha } from "../../../domain/guion-bot/ficha-bot.js";
import {
  HORAS_AVISO_SIN_RESPUESTA, elegirReemplazo, idBotonReubicacion, puedeResponderse, textoMotivo,
  type EstadoPropuesta, type MotivoReubicacion, type RespuestaReubicacion,
} from "../../../domain/reservas/reubicacion.js";
import type { ColaTareas } from "../../compartido/puertos/cola-tareas.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import { dentroDeVentana } from "../mensajes/ventana-conversacion.js";
import type { AgendaEquipo, BarberoActivo, CitaEquipo } from "../puertos/agenda-equipo.js";
import { numeroParaVentana, type BarberiaMensajeria, type DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { PropuestaReubicacion, RepositorioPropuestasReubicacion } from "../puertos/propuestas-reubicacion.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import type { AvisosGuion } from "./avisos-guion.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";

export const TAREA_VENCE_REUBICACION = "reubicacion-sin-respuesta";
export interface DatosVenceReubicacion { barberiaId: string; propuestaId: string }

export interface HuecoReubicacion { barberoId: string; nombre: string; inicio: Date }

export interface DependenciasReubicar {
  agenda: Pick<AgendaEquipo, "citas" | "barberosActivos">;
  propuestas: RepositorioPropuestasReubicacion;
  /** El barbero está libre para ese servicio a esa hora (misma regla que al reservar en la web). */
  libre: (barberiaId: string, barberoId: string, servicioId: string, inicio: Date, zonaHoraria: string) => Promise<boolean>;
  /** Próximas horas libres para ese servicio con otros barberos, desde una fecha. */
  huecos: (barberia: BarberiaMensajeria, servicioId: string, excluirBarberoId: string, desde: string) => Promise<HuecoReubicacion[]>;
  /** Pasa la cita al otro barbero (y reprograma sus avisos). Lanza ErrorConflicto si la cita o el hueco cambiaron. */
  reasignar: (datos: { barberiaId: string; reservaId: string; anterior: { barberoId: string; inicio: Date }; barberoId: string; inicio: Date }) => Promise<void>;
  reservas: Pick<ReservasCliente, "obtener" | "cancelar">;
  bloquear: (barberiaId: string, barberoId: string, inicio: Date, fin: Date) => Promise<void>;
  enlaceReserva: (barberia: BarberiaMensajeria, telefono: string) => Promise<string>;
  registro: Pick<RegistroMensajes, "ultimoEntrante">;
  enviador: EnviadorMensajes;
  directorio: Pick<DirectorioBarberias, "telefonoDueno" | "contactosEquipo">;
  avisos: Pick<AvisosGuion, "aEquipo">;
  cola: ColaTareas;
  reloj: Reloj;
}

export interface OpcionesReubicacion {
  /** Barbero que aceptó tomar las citas: se le propone al cliente donde esté libre. */
  preferidoId?: string;
  /** El día ya se cerró al pedir el traspaso: no se vuelve a bloquear. */
  diaCerrado?: boolean;
}

export interface ResultadoReubicacion {
  /** Lo que se le responde al barbero. */
  texto: string;
  enviadas: number;
  /** Clientes a los que WhatsApp no deja escribir (no escribieron en 24 h): los llama el dueño. */
  porLlamar: number;
}

const primerNombre = (n: string | null | undefined) => n?.trim().split(/\s+/)[0] ?? "";
const recortar = (t: string, max = 20) => t.length <= max ? t : `${t.slice(0, max - 1)}…`;

/**
 * Un barbero no puede atender un día y tiene citas: a cada cliente se le propone otro barbero libre a la misma hora,
 * con botones. La cita solo se mueve si el cliente acepta. El día del barbero se cierra para que nadie más reserve con él.
 */
export class ReubicarCitas {
  constructor(private readonly d: DependenciasReubicar) {}

  /** «jueves 24 a las 10:00» */
  private cuando(inicio: Date, zona: string) {
    const fecha = fechaLocal(inicio, zona);
    return `${NOMBRE_DIA[diaFicha(fecha)]} ${+fecha.slice(8)} a las ${etiquetaHora(minutoLocal(inicio, zona))}`;
  }

  async proponer(barberia: BarberiaMensajeria, barbero: { id: string; nombre: string; telefono: string }, fecha: string,
    motivo: MotivoReubicacion, opciones: OpcionesReubicacion = {}): Promise<ResultadoReubicacion> {
    const zona = barberia.zonaHoraria;
    const ahora = this.d.reloj.ahora();
    const inicioDia = instanteDesdeHoraLocal(fecha, 0, zona);
    const finDia = instanteDesdeHoraLocal(sumarDias(fecha, 1), 0, zona);
    const citas = await this.d.agenda.citas(barberia.id, barbero.id, inicioDia < ahora ? ahora : inicioDia, finDia);
    const otros = (await this.d.agenda.barberosActivos(barberia.id)).filter((b) => b.id !== barbero.id);
    const cargas = new Map<string, CitaEquipo[]>();
    const citasDe = async (b: BarberoActivo) => {
      if (!cargas.has(b.id)) cargas.set(b.id, await this.d.agenda.citas(barberia.id, b.id, inicioDia, finDia).catch(() => []));
      return cargas.get(b.id)!;
    };
    // Lo recomendado en este mismo aviso cuenta como ocupado: dos clientes a la misma hora no reciben al mismo barbero.
    const recomendados: { barberoId: string; inicio: Date; fin: Date }[] = [];
    const lineas: string[] = [];
    let enviadas = 0;
    let porLlamar = 0;
    for (const cita of citas) {
      const candidatos = await Promise.all(otros.map(async (b) => {
        const ocupado = recomendados.some((r) => r.barberoId === b.id && r.inicio < cita.fin && cita.inicio < r.fin);
        const libre = !ocupado && b.servicioIds.includes(cita.servicioId)
          && await this.d.libre(barberia.id, b.id, cita.servicioId, cita.inicio, zona).catch(() => false);
        return { id: b.id, nombre: b.nombre, servicioIds: b.servicioIds, libre, citasDelDia: (await citasDe(b)).length };
      }));
      // El barbero que aceptó las citas va primero; donde está ocupado, se elige otro como siempre.
      const preferido = candidatos.find((c) => c.id === opciones.preferidoId && c.libre && c.servicioIds.includes(cita.servicioId));
      const reemplazo = preferido ?? elegirReemplazo(cita.servicioId, candidatos.filter((c) => c.id !== opciones.preferidoId));
      const ultimo = await this.d.registro.ultimoEntrante(barberia.id, cita.telefono, numeroParaVentana(barberia));
      const enVentana = dentroDeVentana(ultimo, ahora);
      const propuesta = await this.d.propuestas.crear({
        barberiaId: barberia.id, reservaId: cita.id, barberoOriginalId: barbero.id, inicio: cita.inicio,
        barberoPropuestoId: reemplazo?.id ?? null, motivo, estado: enVentana ? "enviada" : "no_enviada", telefono: cita.telefono,
      });
      const hora = etiquetaHora(minutoLocal(cita.inicio, zona));
      const quien = primerNombre(cita.cliente) || "Cliente";
      if (!propuesta) {
        lineas.push(`• ${hora} ${quien}: ya tenía una propuesta en curso`);
        continue;
      }
      if (reemplazo) recomendados.push({ barberoId: reemplazo.id, inicio: cita.inicio, fin: cita.fin });
      if (!enVentana) {
        porLlamar++;
        lineas.push(`• ${hora} ${quien} (${cita.telefono}): no escribió en 24 h, WhatsApp no deja escribirle. Hay que llamarlo${reemplazo ? ` (${primerNombre(reemplazo.nombre)} está libre a esa hora)` : ""}`);
        continue;
      }
      const enviado = await this.d.enviador.enviar(barberia, cita.telefono,
        this.mensajePropuesta(barberia, barbero.nombre, cita, reemplazo?.nombre ?? null, motivo, propuesta.id)).catch(() => false);
      if (!enviado) {
        lineas.push(`• ${hora} ${quien} (${cita.telefono}): no pude enviarle el mensaje. Hay que llamarlo`);
        porLlamar++;
        continue;
      }
      enviadas++;
      lineas.push(`• ${hora} ${quien}: ${reemplazo ? `le propuse a *${primerNombre(reemplazo.nombre)}*` : "nadie libre a esa hora; le ofrecí otras horas"}`);
      // Si no responde, el dueño recibe un aviso unas horas antes para llamarlo. La cita no se mueve sola.
      const aviso = new Date(Math.max(+cita.inicio - HORAS_AVISO_SIN_RESPUESTA * 3_600_000, +ahora + 30 * 60_000));
      if (aviso < cita.inicio) {
        await this.d.cola.encolar(TAREA_VENCE_REUBICACION, { barberiaId: barberia.id, propuestaId: propuesta.id } satisfies DatosVenceReubicacion,
          { ejecutarEn: aviso, claveUnica: `reubicacion:${propuesta.id}` }).catch(() => {});
      }
    }
    // Se cierra el día después de avisar: nadie más puede reservar con él. Las citas siguen hasta que cada cliente decida.
    let cerrado = true;
    if (!opciones.diaCerrado) {
      try {
        await this.d.bloquear(barberia.id, barbero.id, inicioDia < ahora ? ahora : inicioDia, finDia);
      } catch (error) {
        if (!(error instanceof ErrorReglaNegocio) && !(error instanceof ErrorValidacion)) throw error;
        cerrado = false;
      }
    }
    const dia = this.dia(fecha, ahora, zona);
    const resumen = lineas.join("\n");
    const dueno = await this.d.directorio.telefonoDueno(barberia.id);
    if (dueno && dueno !== barbero.telefono) {
      const titulo = `*${barbero.nombre} no atenderá ${dia}*${textoMotivo(motivo)}. Tenía ${citas.length === 1 ? "1 cita" : `${citas.length} citas`}:`;
      await this.d.avisos.aEquipo(barberia, dueno, { tipo: "texto", texto: `${titulo}\n${resumen}\n\n${cerrado ? "Cerré su agenda de ese día." : "No pude cerrar su agenda: revísala en el panel."} Te aviso si alguien no responde.` },
        ["Barbero no atenderá", barbero.nombre, dia, `${enviadas} cliente(s) avisados, ${porLlamar} por llamar`]).catch(() => false);
    }
    const texto = citas.length
      ? `Listo. Avisé a tus clientes de ${dia}:\n${resumen}\n\n${cerrado ? "Cerré tu agenda de ese día" : "No pude cerrar tu agenda: revísala en el panel"}${dueno && dueno !== barbero.telefono ? " y le mandé el resumen al admin" : ""}. Cada cliente decide con un botón; nada se mueve sin su respuesta.`
      : `No tienes citas ${dia}. ${cerrado ? "Cerré tu agenda de ese día." : "No pude cerrar tu agenda: revísala en el panel."}`;
    return { texto, enviadas, porLlamar };
  }

  private dia(fecha: string, ahora: Date, zona: string) {
    const hoy = fechaLocal(ahora, zona);
    const nombre = `${NOMBRE_DIA[diaFicha(fecha)]} ${+fecha.slice(8)}`;
    return fecha === hoy ? `hoy (${nombre})` : fecha === sumarDias(hoy, 1) ? `mañana (${nombre})` : `el ${nombre}`;
  }

  private mensajePropuesta(barberia: BarberiaMensajeria, original: string, cita: CitaEquipo, reemplazo: string | null,
    motivo: MotivoReubicacion, propuestaId: string): MensajeSaliente {
    const zona = barberia.zonaHoraria;
    const saludo = `Hola${cita.cliente ? ` ${primerNombre(cita.cliente)}` : ""} 👋. Te escribimos de *${barberia.nombre}*.`;
    const aviso = `*${primerNombre(original)}* no podrá atenderte en tu cita del *${this.cuando(cita.inicio, zona)}*${textoMotivo(motivo)}. Disculpa el cambio. 🙏`;
    if (reemplazo) {
      return { tipo: "botones", cuerpo: `${saludo}\n\n${aviso}\n\nTe recomendamos a *${primerNombre(reemplazo)}*: también hace *${cita.servicio}* y está libre a la misma hora. ¿Te atiende ${primerNombre(reemplazo)}?`,
        botones: [{ id: idBotonReubicacion.si(propuestaId), titulo: recortar(`Sí, con ${primerNombre(reemplazo)}`) },
          { id: idBotonReubicacion.otra(propuestaId), titulo: "Otra hora" }, { id: idBotonReubicacion.cancelar(propuestaId), titulo: "Cancelar" }] };
    }
    return { tipo: "botones", cuerpo: `${saludo}\n\n${aviso}\n\nA esa hora no hay otro barbero libre para *${cita.servicio}*. ¿Te muestro otras horas?`,
      botones: [{ id: idBotonReubicacion.otra(propuestaId), titulo: "Ver otras horas" }, { id: idBotonReubicacion.cancelar(propuestaId), titulo: "Cancelar" }] };
  }

  /** El cliente tocó un botón de la propuesta. Devuelve lo que se le responde. */
  async responder(barberia: BarberiaMensajeria, telefono: string, r: RespuestaReubicacion): Promise<MensajeSaliente> {
    const p = await this.d.propuestas.obtener(barberia.id, r.propuestaId);
    if (!p || p.telefono !== telefono) return { tipo: "texto", texto: "No encontré ese cambio de cita. Escribe *mis citas* para ver las tuyas." };
    if (!puedeResponderse(p.estado)) return { tipo: "texto", texto: "Ese cambio ya quedó resuelto. Escribe *mis citas* para ver tus citas." };
    const reserva = await this.d.reservas.obtener(barberia.id, p.reservaId);
    if (!reserva || (reserva.estado !== "PENDIENTE" && reserva.estado !== "CONFIRMADA")
      || reserva.barberoId !== p.barberoOriginalId || +reserva.inicio !== +p.inicio) {
      return { tipo: "texto", texto: "Tu cita ya cambió desde que te escribimos. Escribe *mis citas* para ver cómo quedó." };
    }
    if (r.tipo === "cancelar") return this.cancelar(barberia, p, telefono);
    if (r.tipo === "otra") return this.otrasHoras(barberia, p, reserva.servicioId ?? null);
    const destino = r.tipo === "si" ? p.barberoPropuestoId && { barberoId: p.barberoPropuestoId, inicio: p.inicio }
      : { barberoId: r.barberoId, inicio: r.inicio };
    if (!destino || destino.barberoId === p.barberoOriginalId) return this.otrasHoras(barberia, p, reserva.servicioId ?? null);
    try {
      await this.d.reasignar({ barberiaId: barberia.id, reservaId: p.reservaId, anterior: { barberoId: p.barberoOriginalId, inicio: p.inicio }, ...destino });
    } catch (error) {
      if (!(error instanceof ErrorConflicto) && !(error instanceof ErrorReglaNegocio) && !(error instanceof ErrorNoEncontrado)) throw error;
      const otras = await this.otrasHoras(barberia, p, reserva.servicioId ?? null);
      return otras.tipo === "lista" || otras.tipo === "botones" ? { ...otras, cuerpo: `Ese horario se acaba de ocupar. ${otras.cuerpo}` } : otras;
    }
    const estado: EstadoPropuesta = r.tipo === "si" ? "aceptada" : "otra_hora";
    await this.d.propuestas.avanzar(barberia.id, p.id, p.estado, estado, this.d.reloj.ahora());
    const nombre = (await this.d.agenda.barberosActivos(barberia.id).catch(() => [])).find((b) => b.id === destino.barberoId)?.nombre ?? "tu nuevo barbero";
    const cuando = this.cuando(destino.inicio, barberia.zonaHoraria);
    await this.avisarNuevoBarbero(barberia, destino.barberoId, reserva.nombreCliente, reserva.servicio, cuando);
    return { tipo: "texto", texto: `✅ Listo. Tu cita queda con *${primerNombre(nombre)}* el *${cuando}* (${reserva.servicio}). ¡Te esperamos!` };
  }

  private async cancelar(barberia: BarberiaMensajeria, p: PropuestaReubicacion, telefono: string): Promise<MensajeSaliente> {
    try {
      await this.d.reservas.cancelar(barberia.id, p.reservaId);
    } catch (error) {
      if (!(error instanceof ErrorReglaNegocio) && !(error instanceof ErrorConflicto)) throw error;
      return { tipo: "texto", texto: "No pude cancelar esa cita (quizá ya empezó). Escribe «hablar con alguien» y te ayudamos." };
    }
    await this.d.propuestas.avanzar(barberia.id, p.id, p.estado, "cancelada", this.d.reloj.ahora());
    const url = await this.d.enlaceReserva(barberia, telefono);
    return { tipo: "enlace", cuerpo: "Listo, cancelé tu cita. Cuando quieras, elige otra hora aquí:", textoBoton: "Reservar otra hora", url };
  }

  /** Otras horas libres para el mismo servicio, con otros barberos: se elige tocando y la cita se mueve con su «sí». */
  private async otrasHoras(barberia: BarberiaMensajeria, p: PropuestaReubicacion, servicioId: string | null): Promise<MensajeSaliente> {
    const huecos = servicioId
      ? await this.d.huecos(barberia, servicioId, p.barberoOriginalId, fechaLocal(p.inicio, barberia.zonaHoraria)).catch(() => []) : [];
    const cancelar = { id: idBotonReubicacion.cancelar(p.id), titulo: "Cancelar mi cita" };
    if (!huecos.length) {
      return { tipo: "botones", cuerpo: "No encontré horas libres con otro barbero en los próximos días. Puedes cancelar tu cita o escribir «hablar con alguien».",
        botones: [{ id: cancelar.id, titulo: "Cancelar" }] };
    }
    const zona = barberia.zonaHoraria;
    return { tipo: "lista", cuerpo: "Estas son las horas libres más cercanas. Toca la que prefieras y tu cita se mueve ahí:", textoBoton: "Ver horas",
      secciones: [{ titulo: "Horas libres", filas: [
        ...huecos.slice(0, 8).map((h) => ({ id: idBotonReubicacion.hora(p.id, h.barberoId, h.inicio),
          titulo: recortar(this.cuando(h.inicio, zona).replace(" a las ", " · "), 24), descripcion: `Con ${primerNombre(h.nombre)}` })),
        cancelar,
      ] }] };
  }

  private async avisarNuevoBarbero(barberia: BarberiaMensajeria, barberoId: string, cliente: string | null, servicio: string, cuando: string) {
    const contacto = (await this.d.directorio.contactosEquipo(barberia.id, barberoId).catch(() => [])).find((c) => c.rol === "barbero");
    if (!contacto) return;
    await this.d.avisos.aEquipo(barberia, contacto.telefono,
      { tipo: "texto", texto: `*Nueva cita para ti:* ${cliente ? primerNombre(cliente) : "un cliente"} · ${servicio} · ${cuando}. Pasó a tu agenda porque su barbero no podía atenderlo.` },
      ["Nueva cita (cambio de barbero)", cliente ?? "Cliente", servicio, cuando]).catch(() => false);
  }

  /** Pasaron las horas y el cliente no respondió: se le avisa al dueño para que lo llame. La cita no se mueve sola. */
  async vencer({ barberiaId, propuestaId }: DatosVenceReubicacion, barberia: BarberiaMensajeria | null): Promise<boolean> {
    const p = await this.d.propuestas.obtener(barberiaId, propuestaId);
    if (!barberia || !p || p.estado !== "enviada") return false;
    if (!await this.d.propuestas.avanzar(barberiaId, p.id, "enviada", "sin_respuesta", this.d.reloj.ahora())) return false;
    const reserva = await this.d.reservas.obtener(barberiaId, p.reservaId);
    if (!reserva || reserva.barberoId !== p.barberoOriginalId || +reserva.inicio !== +p.inicio) return false;
    const dueno = await this.d.directorio.telefonoDueno(barberiaId);
    if (!dueno) return false;
    const cuando = this.cuando(p.inicio, barberia.zonaHoraria);
    const cliente = reserva.nombreCliente ? `${reserva.nombreCliente} (${reserva.telefono})` : reserva.telefono;
    return this.d.avisos.aEquipo(barberia, dueno, { tipo: "texto",
      texto: `*${cliente} no respondió* al cambio de su cita del ${cuando} con ${reserva.barbero} (${reserva.servicio}). Llámalo para resolverlo; la cita sigue como estaba.` },
    ["Cliente sin respuesta al cambio", cliente, `${reserva.servicio} con ${reserva.barbero}`, cuando]);
  }
}
