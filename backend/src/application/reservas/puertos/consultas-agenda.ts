import type { EstadoReserva } from "../../../domain/reservas/estado-reserva.js";
import type { EstadoLlegada } from "../../../domain/reservas/llegada.js";

export interface CitaAgendaLeida {
  id: string;
  inicio: Date;
  fin: Date;
  estado: EstadoReserva;
  precioCentavos: number;
  notas: string | null;
  llegada: EstadoLlegada | null;
  llegadaEn: Date | null;
  creadoEn: Date;
  barbero: { id: string; nombre: string };
  servicio: { id: string; nombre: string };
  cliente: { id: string; nombre: string | null; telefono: string };
}

export interface FiltroAgenda {
  barberiaId: string;
  /** Citas que empiezan desde (incluido) hasta (excluido). */
  desde: Date;
  hasta: Date;
  barberoId?: string;
}

/** Lecturas de citas para el panel. */
export interface ConsultasAgenda {
  /** Ordenadas por hora de inicio. */
  listar(filtro: FiltroAgenda): Promise<CitaAgendaLeida[]>;
  /** Moneda de la barbería; null si no existe. */
  barberia(barberiaId: string): Promise<{ moneda: string } | null>;
}
