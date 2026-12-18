/** Avisos que salen de la caja (se envían en segundo plano). */
export interface NotificadorCaja {
  /** La caja se cerró: el dueño recibe el resumen. */
  cajaCerrada(evento: { barberiaId: string; cajaId: string }): Promise<void>;
}
