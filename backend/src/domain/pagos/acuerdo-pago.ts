import { ErrorValidacion } from "../compartido/error-dominio.js";
import { MODALIDADES_PAGO, type ModalidadPago, type ReglasBarberia } from "../barberias/reglas-barberia.js";

/** Tope del sueldo por periodo: Bs 1 000 000, para atrapar ceros de más. */
const SUELDO_MAX_CENTAVOS = 100_000_000;

/** Cómo se le paga a un barbero. */
export interface AcuerdoPago {
  modalidad: ModalidadPago;
  /** Sueldo por periodo (sueldo y mixta). */
  sueldoCentavos: number;
  /** % de comisión (comisionFija y mixta). */
  porcentaje: number;
  /**
   * Excepciones de este barbero (comisionServicio): servicioId → %.
   * El servicio que no está aquí paga el % que tiene el servicio en la barbería.
   */
  porcentajes: Record<string, number>;
}

/** Deja el acuerdo limpio: solo los campos que usa su modalidad. Lanza si algo no cuadra. */
export function validarAcuerdo(acuerdo: AcuerdoPago, reglas: ReglasBarberia, serviciosValidos: ReadonlySet<string>): AcuerdoPago {
  const { modalidad } = acuerdo;
  if (!MODALIDADES_PAGO.includes(modalidad)) throw new ErrorValidacion("Forma de pago desconocida");
  if (!reglas.pagos.modalidades[modalidad]) throw new ErrorValidacion("Esta barbería no usa esa forma de pago");

  const conSueldo = modalidad === "sueldo" || modalidad === "mixta";
  const conPorcentaje = modalidad === "comisionFija" || modalidad === "mixta";
  if (conSueldo && !entero(acuerdo.sueldoCentavos, 1, SUELDO_MAX_CENTAVOS)) throw new ErrorValidacion("Escribe un sueldo válido");
  if (conPorcentaje && !entero(acuerdo.porcentaje, 1, 100)) throw new ErrorValidacion("La comisión debe ir de 1 a 100 %");

  const porcentajes: Record<string, number> = {};
  if (modalidad === "comisionServicio") {
    for (const [servicioId, pct] of Object.entries(acuerdo.porcentajes)) {
      if (!serviciosValidos.has(servicioId)) throw new ErrorValidacion("Uno de los servicios no es de esta barbería");
      if (!entero(pct, 0, 100)) throw new ErrorValidacion("Cada comisión debe ir de 0 a 100 %");
      // Un 0 también es una excepción: ese barbero no cobra comisión en ese servicio.
      porcentajes[servicioId] = pct;
    }
  }
  return {
    modalidad,
    sueldoCentavos: conSueldo ? acuerdo.sueldoCentavos : 0,
    porcentaje: conPorcentaje ? acuerdo.porcentaje : 0,
    porcentajes,
  };
}

/**
 * % de comisión de un servicio según el acuerdo (0 si no hay acuerdo o es sueldo fijo).
 * Por servicio: primero la excepción del barbero, luego el % del servicio, si no 0.
 */
export function porcentajeDe(acuerdo: AcuerdoPago | null, servicioId: string, porcentajeServicio: number | null = null): number {
  if (!acuerdo) return 0;
  switch (acuerdo.modalidad) {
    case "sueldo":
      return 0;
    case "comisionFija":
    case "mixta":
      return acuerdo.porcentaje;
    case "comisionServicio":
      return acuerdo.porcentajes[servicioId] ?? porcentajeServicio ?? 0;
  }
}

function entero(valor: number, min: number, max: number): boolean {
  return Number.isInteger(valor) && valor >= min && valor <= max;
}
