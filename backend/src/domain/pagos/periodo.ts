import type { PeriodoPago } from "../barberias/reglas-barberia.js";
import { diaSemana, fechaLocal, instanteDesdeHoraLocal, leerFecha, sumarDias } from "../compartido/zona-horaria.js";

/**
 * Día (YYYY-MM-DD, hora local) en que empieza el periodo siguiente al de `instante`.
 * Semanal: el próximo lunes. Quincenal: el 1 o el 16. Mensual: el 1 del mes siguiente.
 */
export function inicioPeriodoSiguiente(instante: Date, periodo: PeriodoPago, zona: string): string {
  const hoy = fechaLocal(instante, zona);
  const { anio, mes, dia } = leerFecha(hoy);
  const primeroDelMesSiguiente = mes === 12 ? `${anio + 1}-01-01` : `${anio}-${dos(mes + 1)}-01`;
  switch (periodo) {
    case "semanal": {
      // diaSemana: 0 = domingo ... 6 = sábado.
      const faltan = (8 - diaSemana(hoy)) % 7 || 7;
      return sumarDias(hoy, faltan);
    }
    case "quincenal":
      return dia < 16 ? `${anio}-${dos(mes)}-16` : primeroDelMesSiguiente;
    case "mensual":
      return primeroDelMesSiguiente;
  }
}

/** Instante (medianoche local) en que empieza el periodo siguiente. */
export function instanteInicioPeriodoSiguiente(instante: Date, periodo: PeriodoPago, zona: string): Date {
  return instanteDesdeHoraLocal(inicioPeriodoSiguiente(instante, periodo, zona), 0, zona);
}

function dos(n: number): string {
  return String(n).padStart(2, "0");
}
