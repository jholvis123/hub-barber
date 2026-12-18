/** Muestra de un servicio en la web: una foto o un video corto. */
export const TIPOS_MEDIA = ["foto", "video"] as const;
export type TipoMedia = (typeof TIPOS_MEDIA)[number];

/** Segundos que se guardan del video. */
export const SEGUNDOS_VIDEO = 5;
export const BYTES_MAX_FOTO_SERVICIO = 10 * 1024 * 1024;
export const BYTES_MAX_VIDEO_SERVICIO = 80 * 1024 * 1024;
/** Lado mayor final de fotos, videos y portadas. */
export const MEDIDAS_MEDIA = { anchoMax: 1080, altoMax: 1080 };

/** Cómo ve el cliente la muestra de cada servicio. */
export const ESTILOS_SERVICIOS = ["desplegable", "miniatura"] as const;
export type EstiloServicios = (typeof ESTILOS_SERVICIOS)[number];

export function esTipoMedia(valor: string): valor is TipoMedia {
  return (TIPOS_MEDIA as readonly string[]).includes(valor);
}

export interface MediaGuardada {
  tipo: TipoMedia;
  clave: string;
  /** Solo video. */
  portada: string | null;
}

/** Valor guardado -> estilo conocido (por defecto "desplegable"). */
export function aEstiloServicios(valor: string): EstiloServicios {
  return (ESTILOS_SERVICIOS as readonly string[]).includes(valor) ? (valor as EstiloServicios) : "desplegable";
}
