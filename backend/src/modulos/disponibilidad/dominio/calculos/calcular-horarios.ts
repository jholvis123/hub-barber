import { ErrorValidacion } from "../../../../compartido/dominio/errores/error-dominio.js";
import { RangoTiempo } from "../../../../compartido/dominio/objetos-valor/rango-tiempo.js";
import { instanteDesdeHoraLocal } from "../../../../compartido/dominio/objetos-valor/zona-horaria.js";
import type { FranjaLaboral } from "../objetos-valor/franja-laboral.js";

export interface ParametrosCalculoHorarios {
  /** Día a consultar, en hora local de la barbería: "AAAA-MM-DD". */
  fecha: string;
  zonaHoraria: string;
  /** Tramos de trabajo del barbero ese día de la semana. */
  franjas: readonly FranjaLaboral[];
  /** Tiempo ya ocupado: reservas activas y bloqueos. */
  ocupados: readonly RangoTiempo[];
  /** Duración del servicio elegido. */
  duracionMin: number;
  /** Cada cuántos minutos se ofrece un horario (30 -> 9:00, 9:30, 10:00...). */
  intervaloMin: number;
  ahora: Date;
  /** Margen mínimo antes de poder reservar (60 -> no se ofrece nada que empiece en menos de 1 hora). */
  anticipacionMinimaMin: number;
}

export interface HorarioCandidato {
  horario: RangoTiempo;
  /** Minutos desde medianoche, hora local. Sirve para mostrar "09:30" sin volver a convertir. */
  minutoLocal: number;
  /** false = el horario existe pero ya está tomado (la web lo muestra tachado). */
  disponible: boolean;
}

/**
 * Calcula los horarios que se le muestran al cliente para un barbero en un día.
 *
 * - Recorre cada franja en pasos de `intervaloMin`; el servicio completo debe caber en la franja.
 * - Los horarios que empiezan antes de `ahora + anticipacionMinimaMin` no se devuelven.
 * - Los que chocan con algo ocupado se devuelven con `disponible: false`.
 *
 * Función pura: mismas entradas, mismo resultado. No accede a base de datos ni al reloj.
 */
export function calcularHorarios(p: ParametrosCalculoHorarios): HorarioCandidato[] {
  if (!Number.isInteger(p.duracionMin) || p.duracionMin <= 0) {
    throw new ErrorValidacion(`Duración inválida: ${p.duracionMin}`);
  }
  if (!Number.isInteger(p.intervaloMin) || p.intervaloMin <= 0) {
    throw new ErrorValidacion(`Intervalo inválido: ${p.intervaloMin}`);
  }
  if (!Number.isInteger(p.anticipacionMinimaMin) || p.anticipacionMinimaMin < 0) {
    throw new ErrorValidacion(`Anticipación inválida: ${p.anticipacionMinimaMin}`);
  }

  const limite = p.ahora.getTime() + p.anticipacionMinimaMin * 60_000;
  const porMinuto = new Map<number, HorarioCandidato>();

  for (const franja of p.franjas) {
    for (let minuto = franja.inicioMin; minuto + p.duracionMin <= franja.finMin; minuto += p.intervaloMin) {
      if (porMinuto.has(minuto)) continue; // franjas solapadas no duplican horarios

      const inicio = instanteDesdeHoraLocal(p.fecha, minuto, p.zonaHoraria);
      if (inicio.getTime() < limite) continue;

      const horario = RangoTiempo.desdeDuracion(inicio, p.duracionMin);
      const disponible = !p.ocupados.some((ocupado) => ocupado.seSolapaCon(horario));
      porMinuto.set(minuto, { horario, minutoLocal: minuto, disponible });
    }
  }

  return [...porMinuto.values()].sort((a, b) => a.minutoLocal - b.minutoLocal);
}
