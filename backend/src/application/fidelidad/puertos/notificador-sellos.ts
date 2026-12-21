/** Avisos de la tarjeta de sellos (se envían en segundo plano). */
export interface NotificadorSellos {
  /** El cliente sumó un sello: recibe por WhatsApp cuántos lleva. */
  selloSumado(evento: { barberiaId: string; clienteId: string }): Promise<void>;
}
