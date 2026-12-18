/**
 * Archivos públicos (fotos, logos). La base de datos guarda solo la *clave*
 * ("barberias/<id>/barberos/<id>/retrato-1a2b3c4d.webp"), nunca los bytes ni la URL:
 * así se puede pasar del disco a un servicio como S3/R2 sin tocar los datos.
 */
export interface AlmacenArchivos {
  guardar(clave: string, datos: Uint8Array): Promise<void>;
  /** No falla si el archivo ya no existe. */
  eliminar(clave: string): Promise<void>;
  /** URL con la que el navegador descarga el archivo. */
  urlPublica(clave: string): string;
}

/** Convierte una clave opcional en URL; útil al armar respuestas. */
export function urlOpcional(archivos: AlmacenArchivos, clave: string | null): string | null {
  return clave ? archivos.urlPublica(clave) : null;
}
