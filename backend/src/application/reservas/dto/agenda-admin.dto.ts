import type { EstadoReserva } from "../../../domain/reservas/estado-reserva.js";
import type { EstadoLlegada } from "../../../domain/reservas/llegada.js";
import type { MetodoCobro } from "../../../domain/pagos/comision.js";

/** Una cita tal como la ve la agenda del panel. */
export interface CitaAgendaDto {
  id: string;
  inicio: string;
  fin: string;
  estado: EstadoReserva;
  precioCentavos: number;
  precioTexto: string;
  notas: string | null;
  /** Aviso del cliente desde "Cómo llegar". */
  llegada: EstadoLlegada | null;
  llegadaEn: string | null;
  creadoEn: string;
  barbero: { id: string; nombre: string };
  servicio: { id: string; nombre: string };
  cliente: { id: string; nombre: string | null; telefono: string };
  /** Adelanto con QR de la cita (null si no se pidió). estado: esperando | en_revision | aprobado | vencido | cancelado. */
  adelanto: { estado: string; montoCentavos: number; montoTexto: string } | null;
  /** null si no se cobró (aún o nunca). */
  cobro: {
    cobradoCentavos: number;
    cobradoTexto: string;
    descuentoCentavos: number;
    comisionCentavos: number;
    comisionTexto: string;
    metodo: MetodoCobro;
    devueltoCentavos: number;
    /** null si no se devolvió nada. */
    devueltoTexto: string | null;
    atendio: { id: string; nombre: string };
  } | null;
}

export interface ResumenAgendaDto {
  total: number;
  /** Pendientes + confirmadas: lo que sigue ocupando la agenda. */
  vigentes: number;
  completadas: number;
  noAsistio: number;
  canceladas: number;
  /** Vigentes por su precio y atendidas por lo cobrado (o su precio si aún no se cobró), en centavos. */
  ingresoEstimadoCentavos: number;
  ingresoEstimadoTexto: string;
  /** Atendidas que aún no se cobran. */
  porCobrar: number;
  /** Lo ya cobrado en el periodo. */
  cobradoCentavos: number;
  cobradoTexto: string;
}

export interface AgendaDto {
  desde: string;
  hasta: string;
  citas: CitaAgendaDto[];
  resumen: ResumenAgendaDto;
}

/** Acciones que el panel puede hacer sobre una cita. */
export const ACCIONES_CITA = ["confirmar", "cancelar", "completar", "no-asistio"] as const;
export type AccionCita = (typeof ACCIONES_CITA)[number];
