import { ErrorValidacion } from "../errores/error-dominio.js";

/**
 * Conversión entre hora local de una barbería y el instante UTC.
 * Usa solo Intl (nativo de JavaScript), así el dominio no depende de librerías externas.
 * Funciona también con zonas que tienen horario de verano.
 */

const formateadores = new Map<string, Intl.DateTimeFormat>();

function formateador(zona: string): Intl.DateTimeFormat {
  let f = formateadores.get(zona);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat("en-US", {
        timeZone: zona,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      throw new ErrorValidacion(`Zona horaria inválida: ${zona}`);
    }
    formateadores.set(zona, f);
  }
  return f;
}

function partesLocales(instante: Date, zona: string) {
  const partes = formateador(zona).formatToParts(instante);
  const valor = (tipo: Intl.DateTimeFormatPartTypes) => Number(partes.find((p) => p.type === tipo)?.value);
  return {
    anio: valor("year"),
    mes: valor("month"),
    dia: valor("day"),
    hora: valor("hour"),
    minuto: valor("minute"),
    segundo: valor("second"),
  };
}

/** Diferencia en minutos entre la hora local y UTC en ese instante (La Paz = -240). */
function desfaseMin(instante: Date, zona: string): number {
  const p = partesLocales(instante, zona);
  const comoUtc = Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo);
  return Math.round((comoUtc - instante.getTime()) / 60_000);
}

/** Valida una fecha "AAAA-MM-DD" y devuelve sus partes. */
export function leerFecha(fecha: string): { anio: number; mes: number; dia: number } {
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  if (!coincidencia) throw new ErrorValidacion(`Fecha inválida: "${fecha}". Formato esperado AAAA-MM-DD`);
  const [anio, mes, dia] = [Number(coincidencia[1]), Number(coincidencia[2]), Number(coincidencia[3])];
  const prueba = new Date(Date.UTC(anio, mes - 1, dia));
  if (prueba.getUTCFullYear() !== anio || prueba.getUTCMonth() !== mes - 1 || prueba.getUTCDate() !== dia) {
    throw new ErrorValidacion(`Fecha inexistente: "${fecha}"`);
  }
  return { anio, mes, dia };
}

/** Instante UTC que corresponde a "fecha + minutos desde medianoche" en la zona dada. */
export function instanteDesdeHoraLocal(fecha: string, minutosDelDia: number, zona: string): Date {
  const { anio, mes, dia } = leerFecha(fecha);
  const supuestoUtc = Date.UTC(anio, mes - 1, dia, 0, minutosDelDia);
  const desfase1 = desfaseMin(new Date(supuestoUtc), zona);
  let instante = supuestoUtc - desfase1 * 60_000;
  const desfase2 = desfaseMin(new Date(instante), zona);
  if (desfase2 !== desfase1) instante = supuestoUtc - desfase2 * 60_000;
  return new Date(instante);
}

/** Fecha local "AAAA-MM-DD" de un instante en la zona dada. */
export function fechaLocal(instante: Date, zona: string): string {
  const p = partesLocales(instante, zona);
  return `${p.anio}-${String(p.mes).padStart(2, "0")}-${String(p.dia).padStart(2, "0")}`;
}

/** Minutos desde medianoche, en hora local, de un instante. */
export function minutoLocal(instante: Date, zona: string): number {
  const p = partesLocales(instante, zona);
  return p.hora * 60 + p.minuto;
}

/** Día de la semana de una fecha "AAAA-MM-DD": 0 = domingo ... 6 = sábado. */
export function diaSemana(fecha: string): number {
  const { anio, mes, dia } = leerFecha(fecha);
  return new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
}

/** Suma días a una fecha "AAAA-MM-DD". */
export function sumarDias(fecha: string, dias: number): string {
  const { anio, mes, dia } = leerFecha(fecha);
  return new Date(Date.UTC(anio, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

/** "09:30" a partir de minutos desde medianoche. */
export function etiquetaHora(minutosDelDia: number): string {
  const h = Math.floor(minutosDelDia / 60);
  const m = minutosDelDia % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
