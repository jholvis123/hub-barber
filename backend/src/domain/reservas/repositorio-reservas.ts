import type { Reserva } from "./reserva.js";

export interface RepositorioReservas {
  /** Guarda una reserva nueva solo si el barbero sigue libre en ese horario. */
  guardarNuevaSiLibre(reserva: Reserva): Promise<void>;

  /** Busca dentro de la barbería; null si no existe o es de otra barbería. */
  buscarPorId(barberiaId: string, id: string): Promise<Reserva | null>;

  /** Guarda cambios de estado de una reserva existente. */
  actualizar(reserva: Reserva): Promise<void>;
}
