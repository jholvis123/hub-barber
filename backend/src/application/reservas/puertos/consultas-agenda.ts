import type { EstadoReserva } from "../../../domain/reservas/estado-reserva.js";
import type { EstadoLlegada } from "../../../domain/reservas/llegada.js";
import type { MetodoCobro } from "../../../domain/pagos/comision.js";

/** Lo cobrado por una cita atendida. */
export interface CobroCitaLeido {
  cobradoCentavos: number;
  descuentoCentavos: number;
  comisionCentavos: number;
  metodo: MetodoCobro;
  /** Devuelto después al cliente (0 si nada). */
  devueltoCentavos: number;
  /** Quién atendió (puede no ser el reservado). */
  atendio: { id: string; nombre: string };
}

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
  cobro: CobroCitaLeido | null;
  /** Adelanto con QR de la cita (null si no se pidió). estado: esperando | en_revision | aprobado | vencido | cancelado. */
  adelanto: { estado: string; montoCentavos: number } | null;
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
  barberia(barberiaId: string): Promise<{ moneda: string; zonaHoraria: string } | null>;
}
