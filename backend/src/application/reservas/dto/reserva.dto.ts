import type { EstadoReserva } from "../../../domain/reservas/estado-reserva.js";

export interface NuevaReservaDto {
  barberiaId: string;
  barberoId: string;
  servicioId: string;
  /** Instante de inicio tal como lo devolvió la consulta de disponibilidad. */
  inicio: Date;
  cliente: { telefono: string; nombre?: string | null };
  notas?: string | null;
  /** El cliente ya aceptó la propuesta (chat de WhatsApp): nace confirmada y no se le vuelve a preguntar. */
  confirmada?: boolean;
  /** Datos del servicio que el cliente aceptó en la propuesta del chat. */
  cotizacion?: { precioCentavos: number; duracionMin: number; moneda: string };
}

export interface ReservaDto {
  id: string;
  estado: EstadoReserva;
  /** "AAAA-MM-DD" en hora local de la barbería. */
  fecha: string;
  /** "10:30" en hora local. */
  hora: string;
  inicio: string;
  fin: string;
  precioCentavos: number;
  precioTexto: string;
  notas: string | null;
  barbero: { id: string; nombre: string; fotoUrl: string | null };
  servicio: { id: string; nombre: string; duracionMin: number };
  cliente: { nombre: string | null };
  /** La cita se confirma cuando la barbería verifica este adelanto (pagado con su QR). */
  adelanto: { montoCentavos: number; montoTexto: string; estado: string; venceEn: string } | null;
}
