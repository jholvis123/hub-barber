/**
 * Contrato de la API pública (lo que el backend responde y el frontend consume).
 * Si cambia una respuesta del backend, se cambia aquí y TypeScript avisa en ambos lados.
 */

export type PasoReserva = "barbero" | "servicio" | "hora";

export type EstadoReserva = "PENDIENTE" | "CONFIRMADA" | "CANCELADA" | "COMPLETADA" | "NO_ASISTIO";

export interface MarcaBarberia {
  colorPrimario?: string;
  colorFondo?: string;
  logoTexto?: string;
  logoUrl?: string;
  [clave: string]: unknown;
}

export interface BarberoPublico {
  id: string;
  nombre: string;
  especialidad: string | null;
  /** Retrato de medio cuerpo, fondo transparente. */
  fotoUrl: string | null;
  /** Cuerpo entero, fondo transparente. */
  fotoCuerpoUrl: string | null;
  servicioIds: string[];
}

export interface ServicioPublico {
  id: string;
  nombre: string;
  descripcion: string | null;
  precioCentavos: number;
  precioTexto: string;
  duracionMin: number;
}

export interface BarberiaPublica {
  id: string;
  slug: string;
  nombre: string;
  direccion: string | null;
  /** Número público de WhatsApp (+591...). null si la barbería no lo configuró. */
  whatsappNumero: string | null;
  zonaHoraria: string;
  moneda: string;
  tema: { id: string; marca: MarcaBarberia };
  pasosReserva: string[];
  barberos: BarberoPublico[];
  servicios: ServicioPublico[];
}

export interface HorarioDisponible {
  inicio: string;
  fin: string;
  hora: string;
  disponible: boolean;
}

export interface RespuestaDisponibilidad {
  fecha: string;
  zonaHoraria: string;
  horarios: HorarioDisponible[];
}

export interface SolicitudNuevaReserva {
  barberoId: string;
  servicioId: string;
  inicio: string;
  cliente: { telefono: string; nombre?: string };
  notas?: string;
  /** Enlace que envió el bot de WhatsApp: el teléfono verificado reemplaza al escrito. */
  invitacion?: string;
}

/** Datos del cliente que trae el enlace del bot. */
export interface InvitacionPublica {
  /** E.164, ej. "+59171234567". */
  telefono: string;
  nombre: string | null;
}

export interface ReservaPublica {
  id: string;
  estado: EstadoReserva;
  fecha: string;
  hora: string;
  inicio: string;
  fin: string;
  precioCentavos: number;
  precioTexto: string;
  notas: string | null;
  barbero: { id: string; nombre: string; fotoUrl: string | null };
  servicio: { id: string; nombre: string; duracionMin: number };
  cliente: { nombre: string | null };
  /** Solo al crearla: permite confirmar o cancelar esta reserva desde la web. Guardarlo, no mostrarlo. */
  tokenGestion?: string;
}

export interface ErrorApi {
  error: { codigo: string; mensaje: string; detalles?: unknown };
}
