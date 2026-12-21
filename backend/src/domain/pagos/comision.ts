import { ErrorValidacion } from "../compartido/error-dominio.js";
import type { BaseComision } from "../barberias/reglas-barberia.js";
import { porcentajeDe, type AcuerdoPago } from "./acuerdo-pago.js";

export const QUIENES_DESCUENTAN = ["dueno", "barbero"] as const;
export type QuienDescuenta = (typeof QUIENES_DESCUENTAN)[number];

export const METODOS_COBRO = ["EFECTIVO", "QR"] as const;
export type MetodoCobro = (typeof METODOS_COBRO)[number];

export interface DatosCobro {
  precioCentavos: number;
  descuentoCentavos: number;
  /** Obligatorio si hay descuento. */
  descuentoPor: QuienDescuenta | null;
  servicioId: string;
  /** % de comisión que tiene el servicio en la barbería (null si no tiene). */
  porcentajeServicio?: number | null;
}

export interface CalculoCobro {
  cobradoCentavos: number;
  porcentajeComision: number;
  baseComisionCentavos: number;
  comisionCentavos: number;
}

/**
 * Lo cobrado y la comisión del barbero.
 * La base sale de las reglas: lo cobrado, el precio normal o, si se elige "según quién", el precio normal
 * cuando el descuento lo dio el dueño (lo absorbe la barbería) y lo cobrado cuando lo dio el barbero.
 */
export function calcularCobro(datos: DatosCobro, acuerdo: AcuerdoPago | null, base: BaseComision): CalculoCobro {
  const { precioCentavos: precio, descuentoCentavos: descuento } = datos;
  if (!Number.isInteger(descuento) || descuento < 0) throw new ErrorValidacion("El descuento no es válido");
  if (descuento > precio) throw new ErrorValidacion("El descuento no puede ser mayor que el precio");
  if (descuento > 0 && !datos.descuentoPor) throw new ErrorValidacion("Indica quién dio el descuento");

  const cobrado = precio - descuento;
  const sobrePrecio = base === "precioNormal" || (base === "segunQuien" && datos.descuentoPor === "dueno");
  const baseComision = sobrePrecio ? precio : cobrado;
  const porcentaje = porcentajeDe(acuerdo, datos.servicioId, datos.porcentajeServicio ?? null);
  return {
    cobradoCentavos: cobrado,
    porcentajeComision: porcentaje,
    baseComisionCentavos: porcentaje > 0 ? baseComision : 0,
    comisionCentavos: Math.round((baseComision * porcentaje) / 100),
  };
}
