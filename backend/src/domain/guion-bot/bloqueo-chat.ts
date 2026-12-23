import type { MotivoReubicacion } from "../reservas/reubicacion.js";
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
const DIA_PEDIDO = /\b(?:pasado manana|manana pasado|manana|hoy|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/g;

function fechaDelDia(dia: string, hoy: string, diaSemanaHoy: number): string {
  if (dia === "hoy") return hoy;
  if (dia === "manana") return sumarDias(hoy, 1);
  if (dia === "pasado manana" || dia === "manana pasado") return sumarDias(hoy, 2);
  const objetivo = DIAS_SEMANA.indexOf(dia as typeof DIAS_SEMANA[number]);
  return sumarDias(hoy, (objetivo - diaSemanaHoy + 7) % 7);
}

/** Día que nombra el texto («hoy», «mañana», «pasado mañana», «el sábado»), dentro de los próximos 7 días. null si no nombra ninguno. */
export function leerDia(normalizado: string, hoy: string, diaSemanaHoy: number): string | null {
  const dia = normalizado.match(DIA_PEDIDO)?.[0];
  if (!dia) return null;
  return dia === "manana" && MANANA_HORA.test(normalizado) ? hoy : fechaDelDia(dia, hoy, diaSemanaHoy);
}

/** Fechas que se mencionan de forma afirmativa en una consulta de agenda. */
export function fechasDeConsulta(normalizado: string, hoy: string, diaSemanaHoy: number): string[] {
  const afirmado = normalizado.split(/\bno (?:las? (?:citas )?de|(?:para )?el|para) /)[0]!
    .replace(/\b(?:las? de|y) pasado\b(?! manana)/g, "y pasado manana");
  return [...new Set((afirmado.match(DIA_PEDIDO) ?? [])
    .map((d) => d === "manana" && MANANA_HORA.test(afirmado) ? hoy : fechaDelDia(d, hoy, diaSemanaHoy)))].sort();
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

/** `barberoId`: el dueño preguntó por un barbero concreto («las citas de Mateo»). */
export type PedidoEquipo = { tipo: "citas"; fecha: string; barberoId?: string; todaLaBarberia?: boolean }
  | { tipo: "citas-varios-dias"; fechas: string[]; barberoId?: string; todaLaBarberia?: boolean }
  | { tipo: "libres"; fecha: string; barberoId?: string; todaLaBarberia?: boolean; /** También preguntó cuántas citas hay. */ conCitas?: boolean }
  | { tipo: "nombre" } | { tipo: "menu" };

const PIDE_LIBRES = /\b(?:libres?|disponibles?|disponibilidad|huecos?|espacios?|(?:horas?|horarios?|turnos?) (?:le |me )?(?:quedan|queda|tiene libre|tengo libre|hay)|(?:le|me) quedan?)\b/;
const SEGUIMIENTO_CITAS = /^(?:y )?(?:las de|las del|para) (hoy|manana|pasado(?: manana)?|manana pasado|lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?: nomas| por favor)?$/;

/** Barbero que nombra el texto: por su nombre completo o su primer nombre, si no lo comparte con otro del equipo. */
export function leerBarberoNombrado(normalizado: string, barberos: { id: string; nombre: string }[]): string | undefined {
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const palabra = (t: string) => new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(normalizado);
  const completo = barberos.filter((b) => norm(b.nombre).length > 2 && palabra(norm(b.nombre)));
  if (completo.length === 1) return completo[0]!.id;
  const primeros = barberos.map((b) => ({ id: b.id, primero: norm(b.nombre).split(/\s+/)[0]! }));
  const nombrados = primeros.filter((b) => b.primero.length > 2 && palabra(b.primero)
    && primeros.filter((o) => o.primero === b.primero).length === 1);
  return nombrados.length === 1 ? nombrados[0]!.id : undefined;
}

/**
 * Lo que alguien del equipo pide por WhatsApp, fuera de bloqueos y días libres:
 * «mis citas de hoy», «qué tengo mañana», «cuántas citas tiene Mateo», «qué horas le quedan a Brayan mañana»,
 * «cómo aparezco en la web». Lo demás («hola», algo que no entiende) es "menu".
 */
export function leerPedidoEquipo(normalizado: string, hoy: string, diaSemanaHoy: number,
  barberos: { id: string; nombre: string }[] = []): PedidoEquipo {
  const dia = leerDia(normalizado, hoy, diaSemanaHoy);
  const barberoId = leerBarberoNombrado(normalizado, barberos);
  const todaLaBarberia = /\b(?:de (?:toda )?la barberia|de todos|todas las citas|todo el equipo|agenda general|agenda completa)\b/.test(normalizado);
  const de = barberoId ? { barberoId } : todaLaBarberia ? { todaLaBarberia } : {};
  const pideCitas = /\b(?:citas?|agenda|turnos?|reservas?|clientes?|que tengo|tengo algo|atiendo|cuantas|cuantos|que tiene|tiene algo|atiende|mis horarios|(?:que|cuantos) horarios tengo)\b/.test(normalizado);
  if (PIDE_LIBRES.test(normalizado)) return { tipo: "libres", fecha: dia ?? hoy, ...de, ...(/\bcuant[ao]s\b/.test(normalizado) && { conCitas: true }) };
  const seguimiento = SEGUIMIENTO_CITAS.exec(normalizado)?.[1];
  if (seguimiento) return { tipo: "citas", fecha: fechaDelDia(seguimiento === "pasado" ? "pasado manana" : seguimiento, hoy, diaSemanaHoy), ...de };
  if (pideCitas || /^(?:y )?las (?:de|del) /.test(normalizado) && dia) {
    const fechas = fechasDeConsulta(normalizado, hoy, diaSemanaHoy);
    if (!fechas.length && /\b(?:mis (?:citas|reservas|turnos|horarios)|que (?:citas|reservas|turnos|horarios) tengo|proximas citas)\b/.test(normalizado)) {
      fechas.push(hoy, sumarDias(hoy, 1), sumarDias(hoy, 2));
    }
    if (fechas.length > 1) return { tipo: "citas-varios-dias", fechas, ...de };
    return { tipo: "citas", fecha: fechas[0] ?? hoy, ...de };
  }
  if (/\b(?:nombre|como (?:me )?(?:llamo|aparezco|salgo|figuro)|aparezco|salgo en la web|mi perfil)\b/.test(normalizado)) return { tipo: "nombre" };
  return { tipo: "menu" };
}

/** Botón que confirma el día libre: lleva la fecha, así un toque viejo no cierra otro día. */
export const idBotonDiaLibre = (fecha: string) => `eq-libre:${fecha}`;

export function leerBotonDiaLibre(id: string | null | undefined): string | null {
  return /^eq-libre:(\d{4}-\d{2}-\d{2})$/.exec(id ?? "")?.[1] ?? null;
}

/**
 * Día libre con citas: «Avisar y proponer» pregunta el motivo; con el motivo se avisa a los clientes y se les propone
 * otro barbero. «Que lo vea el admin» solo avisa al dueño (como antes). La fecha va en el id: un toque viejo no cambia otro día.
 */
export type MotivoDiaLibre = MotivoReubicacion;
export const idBotonReubicar = (fecha: string, motivo?: MotivoDiaLibre) => `eq-reub:${fecha}${motivo ? `:${motivo}` : ""}`;
export const idBotonSoloAdmin = (fecha: string) => `eq-admin:${fecha}`;

export function leerBotonReubicar(id: string | null | undefined): { fecha: string; motivo: MotivoDiaLibre | null } | null {
  const m = /^eq-reub:(\d{4}-\d{2}-\d{2})(?::(personales|salud|ninguno))?$/.exec(id ?? "");
  return m ? { fecha: m[1]!, motivo: (m[2] as MotivoDiaLibre | undefined) ?? null } : null;
}

/**
 * «Pasar a otro barbero»: sin barbero abre la lista; con barbero pide el motivo; con motivo le pregunta a ese barbero.
 * La fecha va en el id: un toque viejo no cambia otro día.
 */
export const idBotonPasar = (fecha: string, destinoId?: string, motivo?: MotivoDiaLibre) =>
  `eq-pasar:${fecha}${destinoId ? `:${destinoId}${motivo ? `:${motivo}` : ""}` : ""}`;

export function leerBotonPasar(id: string | null | undefined): { fecha: string; destinoId: string | null; motivo: MotivoDiaLibre | null } | null {
  const m = /^eq-pasar:(\d{4}-\d{2}-\d{2})(?::([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?::(personales|salud|ninguno))?)?$/.exec(id ?? "");
  return m ? { fecha: m[1]!, destinoId: m[2] ?? null, motivo: (m[3] as MotivoDiaLibre | undefined) ?? null } : null;
}

export function leerBotonSoloAdmin(id: string | null | undefined): string | null {
  return /^eq-admin:(\d{4}-\d{2}-\d{2})$/.exec(id ?? "")?.[1] ?? null;
}

/** Botones del menú del equipo: ver citas de un día o pedir el día libre (pide confirmar). */
export const idBotonCitasEquipo = (dia: "hoy" | "manana") => `eq-citas:${dia}`;
export const idBotonPedirLibre = "eq-libre-pide:manana";

/** Botones de consulta del equipo: citas u horas libres de un día, de un barbero (o de todos con «todos»). */
export const idBotonConsultaEquipo = (tipo: "citas" | "libres", fecha: string, barberoId?: string | null) =>
  `eq-${tipo === "citas" ? "ver" : "libres"}:${fecha}:${barberoId === null ? "barberia" : barberoId ?? "todos"}`;

export function leerBotonConsultaEquipo(id: string | null | undefined): Extract<PedidoEquipo, { tipo: "citas" | "libres" }> | null {
  const m = /^eq-(ver|libres):(\d{4}-\d{2}-\d{2}):([0-9a-f-]{36}|todos|barberia)$/.exec(id ?? "");
  if (!m) return null;
  return { tipo: m[1] === "ver" ? "citas" : "libres", fecha: m[2]!,
    ...(m[3] === "barberia" ? { todaLaBarberia: true } : m[3] !== "todos" ? { barberoId: m[3]! } : {}) };
}
