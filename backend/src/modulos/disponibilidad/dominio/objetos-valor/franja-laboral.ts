import { ErrorValidacion } from "../../../../compartido/dominio/errores/error-dominio.js";

const MINUTOS_DIA = 24 * 60;

/** Tramo de trabajo dentro de un día, en minutos desde medianoche (hora local). 09:00-13:00 = 540-780. */
export class FranjaLaboral {
  private constructor(
    readonly inicioMin: number,
    readonly finMin: number,
  ) {}

  static crear(inicioMin: number, finMin: number): FranjaLaboral {
    const valido = (m: number) => Number.isInteger(m) && m >= 0 && m <= MINUTOS_DIA;
    if (!valido(inicioMin) || !valido(finMin) || finMin <= inicioMin) {
      throw new ErrorValidacion(`Franja laboral inválida: ${inicioMin}-${finMin}`);
    }
    return new FranjaLaboral(inicioMin, finMin);
  }
}
