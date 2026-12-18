import type { EstadoReserva } from "../../../domain/reservas/estado-reserva.js";
import type { EstadoLlegada } from "../../../domain/reservas/llegada.js";

export interface LlegadaLeida {
  estado: EstadoReserva;
  llegada: EstadoLlegada | null;
}

/** Avisos de llegada del cliente sobre una reserva. */
export interface RepositorioLlegadas {
  /** null si la reserva no existe en esa barbería. */
  leer(barberiaId: string, reservaId: string): Promise<LlegadaLeida | null>;
  guardar(reservaId: string, llegada: EstadoLlegada, en: Date): Promise<void>;
}
