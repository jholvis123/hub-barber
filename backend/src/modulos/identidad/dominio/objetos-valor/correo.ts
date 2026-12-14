import { ErrorValidacion } from "../../../../compartido/dominio/errores/error-dominio.js";

/** Correo en minúsculas y sin espacios: así "Ana@Bar.bo" y "ana@bar.bo" son la misma cuenta. */
export function normalizarCorreo(valor: string): string {
  const correo = valor.trim().toLowerCase();
  if (correo.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw new ErrorValidacion("Correo inválido");
  return correo;
}
