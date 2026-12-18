import type { EstadoReserva } from "../../../domain/reservas/estado-reserva.js";
import type { EstadoLlegada } from "../../../domain/reservas/llegada.js";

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
}

export interface ResumenAgendaDto {
  total: number;
  /** Pendientes + confirmadas: lo que sigue ocupando la agenda. */
  vigentes: number;
  completadas: number;
  noAsistio: number;
  canceladas: number;
  /** Suma de precios de las citas vigentes y completadas, en centavos. */
  ingresoEstimadoCentavos: number;
  ingresoEstimadoTexto: string;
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
