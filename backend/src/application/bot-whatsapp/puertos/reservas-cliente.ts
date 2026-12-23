/** Lo que la mensajería necesita del módulo de reservas (se conecta con un adaptador). */
export type EstadoReservaAviso = "PENDIENTE" | "CONFIRMADA" | "CANCELADA" | "COMPLETADA" | "NO_ASISTIO";

export interface ReservaParaAviso {
  id: string;
  estado: EstadoReservaAviso;
  inicio: Date;
  /** E.164 */
  telefono: string;
  nombreCliente: string | null;
  servicio: string;
  servicioId?: string;
  barberoId: string;
  barbero: string;
  precioTexto: string;
  duracionMin?: number;
  /** Estado del adelanto con QR, si la cita lo pide. */
  adelanto?: { estado: string; montoTexto: string } | null;
}

export interface ReservasCliente {
  obtener(barberiaId: string, reservaId: string): Promise<ReservaParaAviso | null>;
  /** Lanza ErrorReglaNegocio si la reserva ya no se puede confirmar. */
  confirmar(barberiaId: string, reservaId: string): Promise<void>;
  /** Lanza ErrorReglaNegocio si la reserva ya no se puede cancelar. */
  cancelar(barberiaId: string, reservaId: string): Promise<void>;
}
