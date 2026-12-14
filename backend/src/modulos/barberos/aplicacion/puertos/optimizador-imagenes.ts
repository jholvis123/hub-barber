export interface ImagenOptimizada {
  datos: Uint8Array;
  /** Extensión del formato final, sin punto (ej. "webp"). */
  extension: string;
  ancho: number;
  alto: number;
}

/** Reduce y recomprime imágenes para la web. Conserva la transparencia. */
export interface OptimizadorImagenes {
  /** Lanza ErrorValidacion si los bytes no son una imagen válida. */
  optimizar(datos: Uint8Array, medidas: { anchoMax: number; altoMax: number }): Promise<ImagenOptimizada>;
}
