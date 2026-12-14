/**
 * Lecturas de barberías para la web pública. Es un "modelo de lectura":
 * devuelve datos planos listos para armar la respuesta, sin entidades de dominio.
 */
export interface BarberoPublicoLeido {
  id: string;
  nombre: string;
  especialidad: string | null;
  /** Claves en el almacén de archivos (no URLs). */
  fotoRetrato: string | null;
  fotoCuerpo: string | null;
  servicioIds: string[];
}

export interface ServicioPublicoLeido {
  id: string;
  nombre: string;
  descripcion: string | null;
  precioCentavos: number;
  duracionMin: number;
}

export interface BarberiaPublicaLeida {
  id: string;
  slug: string;
  nombre: string;
  direccion: string | null;
  /** Número público de WhatsApp (+591...), para volver al chat tras reservar. */
  whatsappNumero: string | null;
  zonaHoraria: string;
  moneda: string;
  temaId: string;
  marca: Record<string, unknown>;
  pasosReserva: string[];
  /** Solo barberos activos, ordenados. */
  barberos: BarberoPublicoLeido[];
  /** Solo servicios activos, ordenados. */
  servicios: ServicioPublicoLeido[];
}

export interface ConsultasBarberia {
  /** null si no existe o está inactiva. */
  buscarPublicaPorSlug(slug: string): Promise<BarberiaPublicaLeida | null>;
  /** Id de una barbería activa por su slug, o null. */
  buscarIdPorSlug(slug: string): Promise<string | null>;
}
