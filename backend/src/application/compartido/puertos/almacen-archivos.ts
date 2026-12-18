/** Archivos públicos (fotos, logos). */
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
