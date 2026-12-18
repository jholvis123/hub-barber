export interface VideoRecortado {
  /** mp4 (H.264), sin sonido. */
  video: Uint8Array;
  /** Primer cuadro, webp. */
  portada: Uint8Array;
}

/** Recorta y comprime videos para la web. */
export interface ProcesadorVideo {
  /** Lanza ErrorValidacion si no es un video o es más corto que lo pedido. */
  recortar(datos: Uint8Array, inicioSeg: number, duracionSeg: number): Promise<VideoRecortado>;
}
