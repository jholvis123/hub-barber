import { ErrorValidacion } from "../compartido/error-dominio.js";

/** Cuántas fotos de trabajos puede mostrar cada barbero o estilista. */
export const MAX_TRABAJOS_BARBERO = 12;

/** Tamaño final: vertical, como una historia. */
export const MEDIDAS_TRABAJO = { anchoMax: 900, altoMax: 1400 } as const;

/** Título corto opcional ("Balayage miel con ondas"). */
export function normalizarTituloTrabajo(valor: string | null | undefined): string | null {
  const titulo = (valor ?? "").trim().replace(/\s+/g, " ");
  if (!titulo) return null;
  if (titulo.length > 60) throw new ErrorValidacion("El título del trabajo admite hasta 60 caracteres");
  return titulo;
}
