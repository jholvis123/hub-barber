import { ErrorValidacion } from "../../../compartido/reglas/error-dominio.js";

/** Punto en el mapa, en grados decimales. */
export interface Ubicacion {
  lat: number;
  lng: number;
}

/** Medidas de la foto de la entrada, ya optimizada para la web. */
export const MEDIDAS_FOTO_ENTRADA = { anchoMax: 1200, altoMax: 1200 };
export const BYTES_MAX_FOTO_ENTRADA = 10 * 1024 * 1024;

/** Comprueba rangos y redondea a 6 decimales (unos 10 cm). El 0,0 es un error típico de GPS. */
export function validarUbicacion(u: Ubicacion | null): Ubicacion | null {
  if (u === null) return null;
  const { lat, lng } = u;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new ErrorValidacion("La ubicación no es válida");
  }
  if (lat === 0 && lng === 0) throw new ErrorValidacion("La ubicación no es válida");
  return { lat: redondear(lat), lng: redondear(lng) };
}

/** Columnas guardadas -> ubicación (null si falta alguna). */
export function aUbicacion(latitud: number | null, longitud: number | null): Ubicacion | null {
  return latitud === null || longitud === null ? null : { lat: latitud, lng: longitud };
}

function redondear(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}
