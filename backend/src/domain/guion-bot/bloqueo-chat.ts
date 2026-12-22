import { sumarDias } from "../compartido/zona-horaria.js";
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

const DIAS_SEMANA = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"] as const;
const NO_TRABAJA = new RegExp("\\b(?:no (?:voy a |podre |puedo |vamos a |voy |ire |vendre )?(?:trabaj\\w*|ir|ire|vengo|vendre|venir|asist\\w*|"
  + "atiendo|atendere|atender|estare|abro|estoy disponible|al trabajo|a trabajar|a la barberia)|me tomo el dia|dia libre|"
  + "estoy enferm[oa]|me enferme|tengo libre|descanso|falto|faltare|voy a faltar)\\b");
const MANANA_HORA = /\b(?:en|por|de) la manana\b/;
const DIA_PEDIDO = /\b(?:pasado manana|manana|hoy|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/;

/** Día que nombra el texto («hoy», «mañana», «pasado mañana», «el sábado»), dentro de los próximos 7 días. null si no nombra ninguno. */
export function leerDia(normalizado: string, hoy: string, diaSemanaHoy: number): string | null {
  const dia = DIA_PEDIDO.exec(normalizado)?.[0];
  if (!dia) return null;
  if (dia === "hoy") return hoy;
  if (dia === "manana") return MANANA_HORA.test(normalizado) ? hoy : sumarDias(hoy, 1);
  if (dia === "pasado manana") return sumarDias(hoy, 2);
  const objetivo = DIAS_SEMANA.indexOf(dia as typeof DIAS_SEMANA[number]);
  return sumarDias(hoy, (objetivo - diaSemanaHoy + 7) % 7);
}

/**
 * Día que un barbero avisa que no trabaja: «hoy no trabajaré», «mañana no iré al trabajo», «el sábado no vengo», «cierra mi agenda hoy».
 * Devuelve la fecha (YYYY-MM-DD, hoy o dentro de los próximos 7 días) o null si no es un aviso de día libre.
 * «no voy a estar en la mañana» o «bloquea mi tarde» no son un día libre: son un bloqueo de horas (leerBloqueo).
 */
export function leerDiaLibre(normalizado: string, hoy: string, diaSemanaHoy: number): string | null {
  const cierraDia = PIDE.test(normalizado) && /\b(?:dia|agenda|todo|hoy)\b/.test(normalizado)
    && !/\b(?:(?:la|mi) manana|tarde|noche|de \d|desde)\b/.test(normalizado);
  const noTrabaja = NO_TRABAJA.test(normalizado) && !MANANA_HORA.test(normalizado) && !/\btarde\b/.test(normalizado);
  if (!cierraDia && !noTrabaja) return null;
  return leerDia(normalizado, hoy, diaSemanaHoy) ?? hoy;
}

export type PedidoEquipo = { tipo: "citas"; fecha: string } | { tipo: "nombre" } | { tipo: "menu" };

/**
 * Lo que alguien del equipo pide por WhatsApp, fuera de bloqueos y días libres:
 * «mis citas de hoy», «qué tengo mañana», «cómo aparezco en la web». Lo demás («hola», algo que no entiende) es "menu".
 */
export function leerPedidoEquipo(normalizado: string, hoy: string, diaSemanaHoy: number): PedidoEquipo {
  const dia = leerDia(normalizado, hoy, diaSemanaHoy);
  if (/\b(?:citas?|agenda|turnos?|reservas?|clientes?|que tengo|tengo algo|atiendo)\b/.test(normalizado)) return { tipo: "citas", fecha: dia ?? hoy };
  if (/\b(?:nombre|como (?:me )?(?:llamo|aparezco|salgo|figuro)|aparezco|salgo en la web|mi perfil)\b/.test(normalizado)) return { tipo: "nombre" };
  return { tipo: "menu" };
}

/** Botón que confirma el día libre: lleva la fecha, así un toque viejo no cierra otro día. */
export const idBotonDiaLibre = (fecha: string) => `eq-libre:${fecha}`;

export function leerBotonDiaLibre(id: string | null | undefined): string | null {
  return /^eq-libre:(\d{4}-\d{2}-\d{2})$/.exec(id ?? "")?.[1] ?? null;
}

/** Botones del menú del equipo: ver citas de un día o pedir el día libre (pide confirmar). */
export const idBotonCitasEquipo = (dia: "hoy" | "manana") => `eq-citas:${dia}`;
export const idBotonPedirLibre = "eq-libre-pide:manana";
