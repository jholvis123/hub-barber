import type { FichaBot } from "../../../domain/guion-bot/ficha-bot.js";
import type { EstiloBarberos } from "../../../domain/barberos/estilo-barberos.js";
import type { EstiloServicios, MediaGuardada } from "../../../domain/servicios/media-servicio.js";
import type { Ubicacion } from "../../../domain/barberias/ubicacion.js";

/** Lecturas de barberías para la web pública. */
export interface BarberoPublicoLeido {
  id: string;
  nombre: string;
  especialidad: string | null;
  /** Claves en el almacén de archivos (no URLs). */
  fotoRetrato: string | null;
  fotoCuerpo: string | null;
  servicioIds: string[];
  /** Portafolio, en orden: imagen es la clave en el almacén. */
  trabajos: { id: string; imagen: string; titulo: string | null }[];
}

export interface ServicioPublicoLeido {
  id: string;
  nombre: string;
  descripcion: string | null;
  precioCentavos: number;
  duracionMin: number;
  media: MediaGuardada | null;
}

export interface BarberiaPublicaLeida {
  id: string;
  slug: string;
  nombre: string;
  direccion: string | null;
  referencias: string | null;
  ubicacion: Ubicacion | null;
  /** Clave en el almacén, no URL. */
  fotoEntrada: string | null;
  /** Número público de WhatsApp (+591...), para volver al chat tras reservar. */
  whatsappNumero: string | null;
  zonaHoraria: string;
  moneda: string;
  temaId: string;
  marca: Record<string, unknown>;
  pasosReserva: string[];
  /** Redes de la ficha del bot, tal como las cargó el dueño. */
  redes: FichaBot["redes"];
  estiloServicios: EstiloServicios;
  estiloBarberos: EstiloBarberos;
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
