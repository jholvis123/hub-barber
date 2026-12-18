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
  /** El cliente la confirmó (por WhatsApp o desde la web): el barbero y el dueño deben enterarse. */
  reservaConfirmadaPorCliente(evento: EventoReserva): Promise<void>;
  /** El cliente la canceló (por WhatsApp o desde la web): el barbero y el dueño deben enterarse. */
  reservaCanceladaPorCliente(evento: EventoReserva): Promise<void>;
  /** La barbería la canceló (no el cliente): el cliente debe enterarse. */
  reservaCanceladaPorBarberia(evento: EventoReserva): Promise<void>;
}
