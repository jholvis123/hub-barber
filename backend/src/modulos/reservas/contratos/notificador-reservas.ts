/** Avisa al resto del sistema de cambios en una reserva. */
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
