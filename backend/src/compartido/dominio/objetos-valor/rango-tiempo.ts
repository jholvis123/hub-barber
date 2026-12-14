import { ErrorValidacion } from "../errores/error-dominio.js";

const MS_POR_MINUTO = 60_000;

/** Intervalo [inicio, fin) en el tiempo. El fin no se incluye: 10:00-10:30 y 10:30-11:00 no se solapan. */
export class RangoTiempo {
  private constructor(
    readonly inicio: Date,
    readonly fin: Date,
  ) {}

  static crear(inicio: Date, fin: Date): RangoTiempo {
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime())) {
      throw new ErrorValidacion("Fecha inválida en el rango");
    }
    if (fin.getTime() <= inicio.getTime()) {
      throw new ErrorValidacion("El fin del rango debe ser posterior al inicio");
    }
    return new RangoTiempo(new Date(inicio), new Date(fin));
  }

  static desdeDuracion(inicio: Date, duracionMin: number): RangoTiempo {
    return RangoTiempo.crear(inicio, new Date(inicio.getTime() + duracionMin * MS_POR_MINUTO));
  }

  get duracionMin(): number {
    return (this.fin.getTime() - this.inicio.getTime()) / MS_POR_MINUTO;
  }

  seSolapaCon(otro: RangoTiempo): boolean {
    return this.inicio.getTime() < otro.fin.getTime() && otro.inicio.getTime() < this.fin.getTime();
  }

  empiezaAntesDe(instante: Date): boolean {
    return this.inicio.getTime() < instante.getTime();
  }
}
