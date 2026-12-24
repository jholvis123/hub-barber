/** Contrato de la API pública (lo que el backend responde y el frontend consume). */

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
  /** Fotos de sus trabajos, en orden (portafolio). */
  trabajos: TrabajoPublico[];
}

/** Foto de un trabajo hecho. */
export interface TrabajoPublico {
  id: string;
  url: string;
  titulo: string | null;
}

/** Cómo ve el cliente la foto o el video de cada servicio. */
export type EstiloServicios = "desplegable" | "miniatura";

/** Fondo de "Elige tu barbero" (tema Nocturno). */
export type EstiloBarberos = "clasico" | "marquesina" | "cintas" | "anillo";

/** Punto en el mapa, en grados decimales. */
export interface Ubicacion {
  lat: number;
  lng: number;
}

/** Aviso del cliente desde "Cómo llegar". */
export type EstadoLlegada = "en_camino" | "llego";

/** Foto o video corto (5 s, sin sonido) de un servicio. */
export interface MediaServicio {
  tipo: "foto" | "video";
  url: string;
  /** Solo video: primer cuadro. */
  portadaUrl: string | null;
}

export interface ServicioPublico {
  id: string;
  nombre: string;
  descripcion: string | null;
  precioCentavos: number;
  precioTexto: string;
  duracionMin: number;
  media: MediaServicio | null;
}

export interface RedPublica {
  red: "instagram" | "tiktok" | "facebook";
  nombre: string;
  url: string;
}

export interface BarberiaPublica {
  id: string;
  slug: string;
  nombre: string;
  direccion: string | null;
  /** Cómo reconocer el lugar al llegar. */
  referencias: string | null;
  /** Punto en el mapa para "Cómo llegar"; null si la barbería no lo marcó. */
  ubicacion: Ubicacion | null;
  /** Foto de la entrada, para reconocer el local al llegar. */
  fotoEntradaUrl: string | null;
  /** Número público de WhatsApp (+591...). null si la barbería no lo configuró. */
  whatsappNumero: string | null;
  zonaHoraria: string;
  moneda: string;
  tema: { id: string; marca: MarcaBarberia };
  pasosReserva: string[];
  /** Redes de la barbería con su enlace (página «Síguenos»). Vacío si no cargó ninguna. */
  redes: RedPublica[];
  estiloServicios: EstiloServicios;
  estiloBarberos: EstiloBarberos;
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
/** Tarjeta de sellos de un cliente (por su teléfono). */
export interface TarjetaSellos {
  sellos: number;
  meta: number;
  faltan: number;
  /** Ej. "Corte gratis". */
  premio: string;
  premioListo: boolean;
  /** Premios ya usados. */
  canjes: number;
  /** Nunca sumó un sello. */
  nueva: boolean;
  /** Se pierden tras 6 meses sin volver. */
  vencen: boolean;
}

export interface InvitacionPublica {
  /** E.164, ej. "+59171234567". */
  telefono: string;
  nombre: string | null;
  /** null si la barbería no usa la tarjeta de sellos. */
  tarjeta: TarjetaSellos | null;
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
  /**
   * La barbería pide adelanto: la cita queda pendiente hasta que verifique el pago del QR que llega por WhatsApp.
   * estado: esperando | en_revision | aprobado | vencido | cancelado.
   */
  adelanto?: { montoCentavos: number; montoTexto: string; estado: string; venceEn: string } | null;
  /** Solo al crearla: permite confirmar o cancelar esta reserva desde la web. */
  tokenGestion?: string;
}

export interface ErrorApi {
  error: { codigo: string; mensaje: string; detalles?: unknown };
}
