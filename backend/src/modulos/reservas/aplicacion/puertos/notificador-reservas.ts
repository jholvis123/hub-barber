/**
 * Avisa al resto del sistema que pasó algo con una reserva (ej. enviar la tarjeta por WhatsApp).
 * La implementación nunca lanza: si avisar falla, la reserva ya está guardada y eso no se deshace.
 */
export interface EventoReserva {
  barberiaId: string;
  reservaId: string;
}

export interface NotificadorReservas {
  reservaCreada(evento: EventoReserva): Promise<void>;
  /** La barbería la canceló (no el cliente): el cliente debe enterarse. */
  reservaCanceladaPorBarberia(evento: EventoReserva): Promise<void>;
}
