import type { AlmacenArchivos } from "../../compartido/puertos/almacen-archivos.js";
import type { MediaGuardada, TipoMedia } from "../../../domain/servicios/media-servicio.js";

/** Foto o video de un servicio, con URLs listas. */
export interface MediaServicioDto {
  tipo: TipoMedia;
  url: string;
  /** Solo video. */
  portadaUrl: string | null;
}

/** Muestra guardada -> URLs públicas. */
export function aMediaDto(media: MediaGuardada | null, archivos: AlmacenArchivos): MediaServicioDto | null {
  if (!media) return null;
  return { tipo: media.tipo, url: archivos.urlPublica(media.clave), portadaUrl: media.portada ? archivos.urlPublica(media.portada) : null };
}
