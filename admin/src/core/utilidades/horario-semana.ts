import type { FranjaHorario } from "@bar/shared";
import { horaAMinutos, minutosAHora } from "./horas";

/** Franja como se edita en pantalla: horas "09:00". */
export interface FranjaEditable {
  inicio: string;
  fin: string;
}

/** Semana editable: día (0 = domingo) -> franjas de ese día. */
export type SemanaEditable = Record<number, FranjaEditable[]>;

export const MAX_FRANJAS_DIA = 6;

export function semanaVacia(): SemanaEditable {
  return { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
}

export function aSemana(franjas: FranjaHorario[]): SemanaEditable {
  const semana = semanaVacia();
  for (const f of [...franjas].sort((a, b) => a.inicioMin - b.inicioMin)) {
    semana[f.diaSemana]?.push({ inicio: minutosAHora(f.inicioMin), fin: minutosAHora(f.finMin) });
  }
  return semana;
}

/** Problema de cada franja (mismo índice), o null si está bien. Revisa formato, orden y cruces dentro del día. */
export function erroresDelDia(franjas: FranjaEditable[]): (string | null)[] {
  const minutos = franjas.map((f) => ({ inicio: horaAMinutos(f.inicio), fin: horaAMinutos(f.fin) }));
  return minutos.map((m, i) => {
    if (m.inicio === null || m.fin === null) return "Hora incompleta";
    if (m.inicio % 5 !== 0 || m.fin % 5 !== 0) return "Usa minutos múltiplos de 5";
    if (m.fin <= m.inicio) return "La salida debe ser después de la entrada";
    const cruza = minutos.some((o, j) => j !== i && o.inicio !== null && o.fin !== null && m.inicio! < o.fin && o.inicio < m.fin!);
    return cruza ? "Se cruza con otra franja" : null;
  });
}

export function semanaValida(semana: SemanaEditable): boolean {
  return Object.values(semana).every((dia) => erroresDelDia(dia).every((e) => e === null));
}

/** Semana editable -> franjas para la API. Solo llamar con una semana válida. */
export function aFranjas(semana: SemanaEditable): FranjaHorario[] {
  return Object.entries(semana).flatMap(([dia, franjas]) =>
    franjas.map((f) => ({ diaSemana: Number(dia), inicioMin: horaAMinutos(f.inicio)!, finMin: horaAMinutos(f.fin)! })),
  );
}

/** Suma de horas a la semana, para mostrar ("48 h"). */
export function horasSemanales(semana: SemanaEditable): number {
  return aFranjasSeguras(semana).reduce((total, f) => total + (f.finMin - f.inicioMin), 0) / 60;
}

function aFranjasSeguras(semana: SemanaEditable): FranjaHorario[] {
  return Object.values(semana)
    .flat()
    .map((f) => ({ diaSemana: 0, inicioMin: horaAMinutos(f.inicio) ?? 0, finMin: horaAMinutos(f.fin) ?? 0 }))
    .filter((f) => f.finMin > f.inicioMin);
}
