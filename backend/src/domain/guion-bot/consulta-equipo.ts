import type { FichaBot, PreguntaPropia } from "./ficha-bot.js";
import { normalizarFrase } from "./guion.js";

/** Minutos que espera el cliente antes del aviso «el equipo está ocupado». */
export const MINUTOS_DEMORA_CONSULTA = 15;
/** Consultas abiertas por cliente en la última hora; más allá, el bot no vuelve a molestar al dueño. */
export const MAX_CONSULTAS_ABIERTAS = 3;
/** Límite de preguntas propias de la ficha. */
export const MAX_PREGUNTAS_PROPIAS = 20;

export type AccionConsulta = "si" | "no" | "yo" | "guardar" | "solo";

const ACCIONES: readonly AccionConsulta[] = ["si", "no", "yo", "guardar", "solo"];
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Respuestas de los botones rápidos del dueño. */
export const RESPUESTA_RAPIDA: Record<"si" | "no", string> = { si: "Sí, se puede.", no: "Por ahora no, disculpa." };

export const idBotonConsulta = (accion: AccionConsulta, consultaId: string) => `cq:${accion}:${consultaId}`;

export function leerBotonConsulta(id: string | null | undefined): { accion: AccionConsulta; consultaId: string } | null {
  const [prefijo, accion, consultaId, ...resto] = (id ?? "").split(":");
  if (prefijo !== "cq" || resto.length || !ACCIONES.includes(accion as AccionConsulta) || !UUID.test(consultaId ?? "")) return null;
  return { accion: accion as AccionConsulta, consultaId: consultaId! };
}

const SALUDO = /^(?:(?:buen(?:os|as)? (?:dias?|tardes|noches)|hola+|holi+s?|ola+|buenas+|que tal|q tal|hey|oye|bro|disculpa|disculpe|una consulta|consulta|perdon)(?:\s+|$))+/;

/** La pregunta sin saludos, para guardarla y reconocerla la próxima vez. */
export function preguntaLimpia(texto: string): string {
  const n = normalizarFrase(texto);
  return n.replace(SALUDO, "").trim() || n;
}

/** Vale la pena preguntarle al dueño: algo con contenido, no un «jaja» o un emoji. */
export function esConsultable(texto: string): boolean {
  const n = preguntaLimpia(texto);
  const letras = n.replace(/[^a-zñ]/g, "");
  return letras.length >= 6 && n.split(" ").length >= 2 && !/^(?:j[aeij]+|ha+h[ah]*|xd+|ok+|si+|no+)$/.test(letras);
}

/**
 * Suma la respuesta del dueño a las preguntas propias de la ficha.
 * Si ya había una con esa pregunta, la actualiza; con 20 llenas, no se puede.
 */
export function aprenderPregunta(ficha: FichaBot, pregunta: string, respuesta: string): { ficha: FichaBot; resultado: "nueva" | "actualizada" } | "llena" {
  const texto = preguntaLimpia(pregunta).slice(0, 120);
  const r = respuesta.trim().slice(0, 600);
  const igual = (p: PreguntaPropia) => [p.pregunta, ...p.frases].some((f) => normalizarFrase(f) === texto);
  const existente = ficha.preguntas.findIndex(igual);
  if (existente >= 0) {
    const preguntas = ficha.preguntas.map((p, i) => i === existente ? { ...p, respuesta: r } : p);
    return { ficha: { ...ficha, preguntas }, resultado: "actualizada" };
  }
  if (ficha.preguntas.length >= MAX_PREGUNTAS_PROPIAS) return "llena";
  return { ficha: { ...ficha, preguntas: [...ficha.preguntas, { pregunta: texto, frases: [], respuesta: r }] }, resultado: "nueva" };
}
