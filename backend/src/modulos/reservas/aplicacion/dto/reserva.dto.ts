import type { EstadoReserva } from "../../dominio/objetos-valor/estado-reserva.js";

export interface NuevaReservaDto {
  barberiaId: string;
  barberoId: string;
  servicioId: string;
  /** Instante de inicio tal como lo devolvió la consulta de disponibilidad. */
  inicio: Date;
  cliente: { telefono: string; nombre?: string | null };
  notas?: string | null;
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
}
