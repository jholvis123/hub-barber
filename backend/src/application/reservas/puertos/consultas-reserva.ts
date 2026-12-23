import type { EstadoReserva } from "../../../domain/reservas/estado-reserva.js";

/** Reserva con los nombres de barbero, servicio y cliente, para mostrar. */
export interface DetalleReservaLeido {
  id: string;
  estado: EstadoReserva;
  inicio: Date;
  fin: Date;
  precioCentavos: number;
  notas: string | null;
  moneda: string;
  zonaHoraria: string;
  /** fotoRetrato: clave en el almacén de archivos. */
  barbero: { id: string; nombre: string; fotoRetrato: string | null };
  servicio: { id: string; nombre: string; duracionMin: number };
  cliente: { nombre: string | null };
  /** Adelanto con QR de la cita, si la barbería lo pidió. */
  adelanto: { montoCentavos: number; estado: string; venceEn: Date } | null;
}

/** Datos de contacto del cliente: solo para uso interno (avisos), nunca para la web pública. */
export interface ContactoReservaLeido {
  telefono: string;
  nombre: string | null;
}

export interface ConsultasReserva {
  obtenerDetalle(barberiaId: string, reservaId: string): Promise<DetalleReservaLeido | null>;
  obtenerContacto(barberiaId: string, reservaId: string): Promise<ContactoReservaLeido | null>;
}
