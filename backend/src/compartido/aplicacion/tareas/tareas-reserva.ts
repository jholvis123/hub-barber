/**
 * Contrato entre módulos: el módulo de reservas publica estas tareas y el de mensajería las procesa.
 * Ninguno conoce al otro; ambos solo conocen este archivo.
 */
export const TAREA_RESERVA_CREADA = "reserva-creada";
export const TAREA_RECORDATORIO_RESERVA = "reserva-recordatorio";
export const TAREA_CANCELACION_BARBERIA = "reserva-cancelada-barberia";
export const TAREA_AVISO_EQUIPO = "reserva-aviso-equipo";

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
export type EventoEquipo = "creada" | "confirmada" | "cancelada";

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
