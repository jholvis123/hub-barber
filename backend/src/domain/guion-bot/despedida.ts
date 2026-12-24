import { minutoLocal } from "../compartido/zona-horaria.js";

/** Horas en que, después de despedirse, el bot ya no contesta otro «gracias» u «ok». */
export const HORAS_SILENCIO_DESPEDIDA = 12;

const AGRADECE = /\b(?:gracias|grax|graciass+|agradezco|agradecid[oa]|chau|chao|adios|bendiciones|nos vemos|hasta (?:luego|pronto|la proxima|manana|otra))\b/;
// Algo que pide, pregunta o reclama: eso no es una despedida y lo atiende el bot.
const PIDE = /\b(?:reserv\w*|cita|citas|turno|turnos|hora|horas|horario\w*|precio\w*|cuanto|cuesta|cuestan|donde|cuando|como|cancel\w*|anul\w*|reprogram\w*|cambi\w*|mover|puedo|puedes|puede|quiero|quisiera|necesito|tienen|tienes|hay|disponible\w*|pregunta|consulta|pero|aunque|queja|reclamo|problema|mal|malo|tarde|llego|llegar|demora|otro|otra vez|factura|pago|pagar|qr|direccion|ubicacion)\b/;
const RELLENO = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f]/gu;

function limpiar(texto: string): string {
  return texto.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(RELLENO, " ")
    .replace(/[^a-zñ0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * El cliente solo agradece o se despide, sin pedir nada: «gracias, son muy chéveres», «mil gracias, quedó bacán», «chau, nos vemos».
 * Un «gracias, ¿mañana hay hora?» no lo es.
 */
export function esDespedida(texto: string): boolean {
  if (/[¿?]/.test(texto)) return false;
  const n = limpiar(texto);
  if (!n || n.split(" ").length > 14) return false;
  return AGRADECE.test(n) && !PIDE.test(n.replace(/\bhasta (?:manana|otra)\b/g, ""));
}

/** Después de despedirse: un «ok», «listo», «jaja», un emoji o un sticker no piden respuesta. */
export function esCierreCorto(texto: string): boolean {
  const n = limpiar(texto);
  if (/[¿?]/.test(texto)) return false;
  if (!n) return true;
  return /^(?:(?:ok|okey|oki|okas|vale|listo|perfecto|bien|bueno|dale|ya|si|igualmente|igual|tu tambien|usted tambien|ustedes tambien|tambien|saludos|genial|excelente|super|joya|de nada|j[aeij]+|ha+h[ah]*|xd+)\s*){1,4}$/.test(n);
}

/** Una despedida con la hora del local: buen día, buena tarde o buena noche. */
export function textoDespedida(nombre: string | null | undefined, ahora: Date, zona: string): string {
  const hora = Math.floor(minutoLocal(ahora, zona) / 60);
  const deseo = hora >= 5 && hora < 12 ? "Que tengas un buen día" : hora >= 12 && hora < 19 ? "Que tengas una linda tarde" : "Que tengas una buena noche";
  const quien = nombre?.trim().split(/\s+/)[0];
  return `¡Gracias a ti${quien ? `, ${quien}` : ""}! ${deseo}. 👋`;
}

/** Ya se despidió hace poco: el bot no vuelve a contestar un agradecimiento o un «ok». */
export function yaSeDespidio(despedidaEn: string | undefined, ahora: Date): boolean {
  const en = despedidaEn ? Date.parse(despedidaEn) : NaN;
  return Number.isFinite(en) && +ahora - en >= 0 && +ahora - en < HORAS_SILENCIO_DESPEDIDA * 3_600_000;
}
