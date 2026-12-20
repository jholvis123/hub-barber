import { ErrorValidacion } from "../compartido/error-dominio.js";
import { Dinero } from "../compartido/dinero.js";

/** Las horas de la agenda se ofrecen en bloques de 5 minutos. */
export const PASO_DURACION_MIN = 5;
export const DURACION_MAXIMA_MIN = 480;

export function validarNombreServicio(valor: string): string {
  const nombre = valor.trim();
  if (nombre.length < 2 || nombre.length > 60) throw new ErrorValidacion("El nombre del servicio debe tener entre 2 y 60 caracteres");
  return nombre;
}

export function validarDescripcionServicio(valor: string | null | undefined): string | null {
  const texto = valor?.trim() ?? "";
  if (texto.length > 200) throw new ErrorValidacion("La descripción admite hasta 200 caracteres");
  return texto || null;
}

/** El panel trabaja en bolivianos (45 o 45.50); en la base se guardan centavos. */
export function precioACentavos(precio: number): number {
  if (!Number.isFinite(precio) || precio < 0 || precio > 100_000) throw new ErrorValidacion("Precio inválido");
  if (Math.round(precio * 100) !== Math.round(precio * 100 * 1000) / 1000) throw new ErrorValidacion("El precio admite hasta 2 decimales");
  return Dinero.deUnidades(precio).centavos;
}

/** % de comisión del barbero en el servicio: entero de 0 a 100, o null (sin definir). */
export function validarComisionServicio(porcentaje: number | null): number | null {
  if (porcentaje === null) return null;
  if (!Number.isInteger(porcentaje) || porcentaje < 0 || porcentaje > 100) throw new ErrorValidacion("La comisión debe ir de 0 a 100 %");
  return porcentaje;
}

export function validarDuracion(minutos: number): number {
  if (!Number.isInteger(minutos) || minutos < PASO_DURACION_MIN || minutos > DURACION_MAXIMA_MIN || minutos % PASO_DURACION_MIN !== 0) {
    throw new ErrorValidacion(`La duración debe ser de ${PASO_DURACION_MIN} a ${DURACION_MAXIMA_MIN} minutos, en múltiplos de ${PASO_DURACION_MIN}`);
  }
  return minutos;
}
