import { ErrorValidacion } from "../../../../compartido/dominio/errores/error-dominio.js";

/** Una franja de trabajo en hora local: lunes 09:00-13:00 = { diaSemana: 1, inicioMin: 540, finMin: 780 }. */
export interface FranjaSemanal {
  /** 0 = domingo ... 6 = sábado */
  diaSemana: number;
  inicioMin: number;
  finMin: number;
}

const PASO_MIN = 5;
const MAX_FRANJAS_POR_DIA = 6;

/**
 * Valida el horario completo de un barbero y lo devuelve ordenado.
 * Varias franjas por día permiten descansos (09:00-13:00 y 15:00-20:00), pero no pueden encimarse.
 */
export function validarHorarioSemanal(franjas: readonly FranjaSemanal[]): FranjaSemanal[] {
  for (const f of franjas) {
    if (!Number.isInteger(f.diaSemana) || f.diaSemana < 0 || f.diaSemana > 6) throw new ErrorValidacion("Día de la semana inválido");
    for (const minuto of [f.inicioMin, f.finMin]) {
      if (!Number.isInteger(minuto) || minuto < 0 || minuto > 1440 || minuto % PASO_MIN !== 0) {
        throw new ErrorValidacion(`Las horas deben ir de 00:00 a 24:00 en pasos de ${PASO_MIN} minutos`);
      }
    }
    if (f.finMin <= f.inicioMin) throw new ErrorValidacion("Cada franja debe terminar después de empezar");
  }

  const ordenadas = [...franjas].sort((a, b) => a.diaSemana - b.diaSemana || a.inicioMin - b.inicioMin);
  for (let i = 1; i < ordenadas.length; i++) {
    const anterior = ordenadas[i - 1]!;
    const actual = ordenadas[i]!;
    if (anterior.diaSemana === actual.diaSemana && actual.inicioMin < anterior.finMin) {
      throw new ErrorValidacion(`Hay franjas que se enciman el ${NOMBRES_DIA[actual.diaSemana]}`);
    }
  }
  for (let dia = 0; dia < 7; dia++) {
    if (ordenadas.filter((f) => f.diaSemana === dia).length > MAX_FRANJAS_POR_DIA) {
      throw new ErrorValidacion(`Máximo ${MAX_FRANJAS_POR_DIA} franjas por día`);
    }
  }
  return ordenadas.map(({ diaSemana, inicioMin, finMin }) => ({ diaSemana, inicioMin, finMin }));
}

const NOMBRES_DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
