import sharp from "sharp";
import { ErrorValidacion } from "../../../../compartido/dominio/errores/error-dominio.js";
import type { ImagenOptimizada, OptimizadorImagenes } from "../../aplicacion/puertos/optimizador-imagenes.js";

/** WebP con transparencia: liviano para datos móviles y compatible con todos los navegadores actuales. */
export class OptimizadorImagenesSharp implements OptimizadorImagenes {
  async optimizar(datos: Uint8Array, medidas: { anchoMax: number; altoMax: number }): Promise<ImagenOptimizada> {
    try {
      const { data, info } = await sharp(datos, { limitInputPixels: 40_000_000 })
        .rotate() // respeta la orientación EXIF de fotos de celular
        .resize({ width: medidas.anchoMax, height: medidas.altoMax, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82, alphaQuality: 90, effort: 5 })
        .toBuffer({ resolveWithObject: true });
      return { datos: new Uint8Array(data), extension: "webp", ancho: info.width, alto: info.height };
    } catch {
      throw new ErrorValidacion("El archivo no es una imagen válida");
    }
  }
}
