import { ErrorValidacion } from "../errores/error-dominio.js";

/**
 * Monto de dinero guardado en centavos (entero) para evitar errores de redondeo.
 * Ej.: Bs 45,50 -> 4550 centavos.
 */
export class Dinero {
  private constructor(
    readonly centavos: number,
    readonly moneda: string,
  ) {}

  static deCentavos(centavos: number, moneda = "BOB"): Dinero {
    if (!Number.isInteger(centavos) || centavos < 0) {
      throw new ErrorValidacion(`Monto inválido: ${centavos}. Debe ser un entero de centavos >= 0`);
    }
    if (!/^[A-Z]{3}$/.test(moneda)) {
      throw new ErrorValidacion(`Moneda inválida: ${moneda}`);
    }
    return new Dinero(centavos, moneda);
  }

  /** Crea desde unidades (Bs 45.5 -> 4550 centavos). */
  static deUnidades(unidades: number, moneda = "BOB"): Dinero {
    return Dinero.deCentavos(Math.round(unidades * 100), moneda);
  }

  sumar(otro: Dinero): Dinero {
    if (otro.moneda !== this.moneda) {
      throw new ErrorValidacion(`No se pueden sumar ${this.moneda} y ${otro.moneda}`);
    }
    return new Dinero(this.centavos + otro.centavos, this.moneda);
  }

  esIgualA(otro: Dinero): boolean {
    return this.centavos === otro.centavos && this.moneda === otro.moneda;
  }

  /** Texto para mostrar. Sin decimales si el monto es redondo: "Bs 45" / "Bs 45,50". */
  formatear(locale = "es-BO"): string {
    const redondo = this.centavos % 100 === 0;
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: this.moneda,
      minimumFractionDigits: redondo ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(this.centavos / 100);
  }
}
