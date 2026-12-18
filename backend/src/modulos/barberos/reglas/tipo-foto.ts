/**
 * Cada barbero puede tener dos fotos, ambas con fondo transparente:
 *  - retrato: medio cuerpo, para tarjetas y avatares.
 *  - cuerpo:  cuerpo entero, para las vistas grandes de los temas.
 */
export const TIPOS_FOTO = ["retrato", "cuerpo"] as const;
export type TipoFoto = (typeof TIPOS_FOTO)[number];

/** Tamaño máximo final (la foto se reduce sin recortar). Suficiente para pantallas retina de celular. */
export const MEDIDAS_FOTO: Record<TipoFoto, { anchoMax: number; altoMax: number }> = {
  retrato: { anchoMax: 900, altoMax: 900 },
  cuerpo: { anchoMax: 800, altoMax: 1200 },
};

/** Límite del archivo original que se acepta. */
export const BYTES_MAX_FOTO_ORIGINAL = 10 * 1024 * 1024;

export function esTipoFoto(valor: string): valor is TipoFoto {
  return (TIPOS_FOTO as readonly string[]).includes(valor);
}
