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

/** Día (YYYY-MM-DD, hora local) en que empezó el periodo que contiene a `instante`. */
export function inicioPeriodoActual(instante: Date, periodo: PeriodoPago, zona: string): string {
  const hoy = fechaLocal(instante, zona);
  const { anio, mes, dia } = leerFecha(hoy);
  switch (periodo) {
    case "semanal":
      // El lunes de esta semana (domingo cuenta como el último día).
      return sumarDias(hoy, -((diaSemana(hoy) + 6) % 7));
    case "quincenal":
      return `${anio}-${dos(mes)}-${dia < 16 ? "01" : "16"}`;
    case "mensual":
      return `${anio}-${dos(mes)}-01`;
  }
}

/** Días entre dos fechas YYYY-MM-DD (hasta excluido). */
export function diasEntre(desde: string, hasta: string): number {
  const a = leerFecha(desde);
  const b = leerFecha(hasta);
  return Math.round((Date.UTC(b.anio, b.mes - 1, b.dia) - Date.UTC(a.anio, a.mes - 1, a.dia)) / 86_400_000);
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/**
 * Nombre de un periodo para mostrar: "Diciembre 2026" si es un mes completo,
 * si no "1 al 15 dic" o "28 dic al 3 ene" (`hasta` excluido).
 */
export function etiquetaPeriodo(desde: string, hasta: string): string {
  const ultimo = sumarDias(hasta, -1);
  const a = leerFecha(desde);
  const b = leerFecha(ultimo);
  if (a.dia === 1 && leerFecha(hasta).dia === 1 && diasEntre(desde, hasta) >= 28 && a.mes === b.mes) {
    const mes = MESES[a.mes - 1]!;
    return `${mes[0]!.toUpperCase()}${mes.slice(1)} ${a.anio}`;
  }
  if (a.mes === b.mes) return `${a.dia} al ${b.dia} ${MESES_CORTOS[b.mes - 1]}`;
  return `${a.dia} ${MESES_CORTOS[a.mes - 1]} al ${b.dia} ${MESES_CORTOS[b.mes - 1]}`;
}
