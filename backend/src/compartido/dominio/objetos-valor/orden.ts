import { ErrorValidacion } from "../errores/error-dominio.js";

/** Un orden nuevo debe nombrar exactamente los mismos elementos, sin repetir. */
export function validarOrden(idsNuevos: readonly string[], idsActuales: readonly string[]): void {
  const nuevos = new Set(idsNuevos);
  if (nuevos.size !== idsNuevos.length || nuevos.size !== idsActuales.length || idsActuales.some((id) => !nuevos.has(id))) {
    throw new ErrorValidacion("El orden debe incluir todos los elementos una sola vez");
  }
}
