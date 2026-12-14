import { ErrorValidacion } from "../../../../compartido/dominio/errores/error-dominio.js";

const DURACION_MAXIMA_MS = 120 * 24 * 60 * 60 * 1000;

/** Tiempo en que un barbero no atiende (vacaciones, trámite). Solo hacia adelante y de hasta 120 días. */
export function validarBloqueo(inicio: Date, fin: Date, ahora: Date, motivo: string | null | undefined) {
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime())) throw new ErrorValidacion("Fechas inválidas");
  if (fin <= inicio) throw new ErrorValidacion("El bloqueo debe terminar después de empezar");
  if (fin <= ahora) throw new ErrorValidacion("El bloqueo ya pasó");
  if (fin.getTime() - inicio.getTime() > DURACION_MAXIMA_MS) throw new ErrorValidacion("Un bloqueo puede durar hasta 120 días");
  const texto = motivo?.trim() ?? "";
  if (texto.length > 120) throw new ErrorValidacion("El motivo admite hasta 120 caracteres");
  return { inicio, fin, motivo: texto || null };
}
