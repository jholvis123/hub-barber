/** Tareas que publica reservas y procesa el bot. */
export const TAREA_RESERVA_CREADA = "reserva-creada";
export const TAREA_RECORDATORIO_RESERVA = "reserva-recordatorio";
export const TAREA_CANCELACION_BARBERIA = "reserva-cancelada-barberia";
export const TAREA_AVISO_EQUIPO = "reserva-aviso-equipo";
/** Tras confirmar la cita: «Síguenos en nuestras redes», como segundo mensaje. */
export const TAREA_INVITAR_REDES = "reserva-invitar-redes";

export interface DatosTareaReservaCreada {
  barberiaId: string;
  reservaId: string;
}

export interface DatosTareaRecordatorio {
  barberiaId: string;
  reservaId: string;
  /** Inicio de la cita (ISO) cuando se programó: si la cita se movió, el recordatorio se descarta. */
  inicio: string;
}

/** Qué le pasó a la cita, contado al barbero y al dueño. */
/** pagada: el admin verificó el adelanto con QR (la cita no se anunció al crearse). */
export type EventoEquipo = "creada" | "confirmada" | "cancelada" | "pagada";

/** Avisar al barbero de la cita y al dueño de la barbería. */
export interface DatosTareaAvisoEquipo {
  barberiaId: string;
  reservaId: string;
  evento: EventoEquipo;
}

/** La barbería canceló la cita desde el panel: hay que avisarle al cliente. */
export interface DatosTareaCancelacionBarberia {
  barberiaId: string;
  reservaId: string;
}

/** Invitar al cliente a seguir las redes; la tarea revisa que la cita siga confirmada. */
export interface DatosTareaInvitarRedes {
  barberiaId: string;
  reservaId: string;
}
