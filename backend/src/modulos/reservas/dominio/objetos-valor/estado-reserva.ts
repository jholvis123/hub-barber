export const ESTADOS_RESERVA = ["PENDIENTE", "CONFIRMADA", "CANCELADA", "COMPLETADA", "NO_ASISTIO"] as const;

export type EstadoReserva = (typeof ESTADOS_RESERVA)[number];

/** Estados en los que la reserva sigue ocupando el horario del barbero. */
export const ESTADOS_QUE_OCUPAN_AGENDA: readonly EstadoReserva[] = ["PENDIENTE", "CONFIRMADA"];
