import type { TramoHorario } from "./ficha-bot.js";

export interface RangoBloqueo {
  /** "HH:MM" */
  desde: string;
  hasta: string;
}

const PIDE = /\b(bloquea|bloquear|bloquealo|bloqueame|cierra|cerrar|cierrame)\b/;
const hora = (h: string, m?: string) => `${h.padStart(2, "0")}:${(m ?? "00").padStart(2, "0")}`;

/**
 * Rango de hoy que un barbero pide bloquear por WhatsApp: «bloquea mi tarde», «bloquea de 14 a 17:30», «cierra mi agenda hoy».
 * null si no pide un bloqueo; "no_entendi" si lo pide pero no se entiende el rango.
 */
export function leerBloqueo(normalizado: string, tramo: TramoHorario | null): RangoBloqueo | "no_entendi" | null {
  if (!PIDE.test(normalizado)) return null;
  const abre = tramo?.abre ?? "08:00";
  const cierra = tramo?.cierra ?? "21:00";
  const rango = /\b(?:de|desde)(?: las?)? ([01]?\d|2[0-3])(?:[: ]([0-5]\d))? (?:a|hasta)(?: las?)? ([01]?\d|2[0-3])(?:[: ]([0-5]\d))?\b/.exec(normalizado);
  let r: RangoBloqueo | null = null;
  if (rango) r = { desde: hora(rango[1]!, rango[2]), hasta: hora(rango[3]!, rango[4]) };
  else if (/\btarde\b/.test(normalizado)) r = { desde: abre > "14:00" ? abre : "14:00", hasta: cierra };
  else if (/\bmanana\b/.test(normalizado)) r = { desde: abre, hasta: cierra < "13:00" ? cierra : "13:00" };
  else if (/\b(dia|hoy|agenda|todo)\b/.test(normalizado)) r = { desde: abre, hasta: cierra };
  return r && r.desde < r.hasta ? r : "no_entendi";
}

/** Id del botón que confirma el bloqueo: lleva la fecha para que un toque viejo no bloquee otro día. */
export function idBotonBloqueo(fecha: string, r: RangoBloqueo): string {
  return `eq-bloquear:${fecha}:${r.desde.replace(":", "")}-${r.hasta.replace(":", "")}`;
}

export function leerBotonBloqueo(id: string): { fecha: string; rango: RangoBloqueo } | null {
  const m = /^eq-bloquear:(\d{4}-\d{2}-\d{2}):([01]\d|2[0-3])([0-5]\d)-([01]\d|2[0-3])([0-5]\d)$/.exec(id);
  if (!m) return null;
  const rango = { desde: `${m[2]}:${m[3]}`, hasta: `${m[4]}:${m[5]}` };
  return rango.desde < rango.hasta ? { fecha: m[1]!, rango } : null;
}
