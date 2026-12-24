import { leerBarberoNombrado } from "./bloqueo-chat.js";

/**
 * Cita rápida por WhatsApp (solo el dueño): «registra un corte de 30 Bs de Diego».
 * Se necesita, en este orden, el servicio, el monto y el barbero. El bot no guarda memoria: lo que ya se sabe
 * viaja en el id de los botones que manda, y la respuesta siguiente se junta con eso.
 */

/** Hasta Bs 100 000, para atrapar ceros de más. */
export const MONTO_MAX_CITA_RAPIDA = 10_000_000;

export interface PedidoCitaRapida {
  servicioId?: string;
  montoCentavos?: number;
  barberoId?: string;
}

export interface OpcionNombrada {
  id: string;
  nombre: string;
}

const DISPARADOR = /\b(?:cita|atencion|registro|servicio) rapid[oa]\b|\bregistr\w*\b|\banot\w*\b|\bapunt\w*\b/;

/** «quiero registrar una cita rápida», «anota un corte de 30 de Diego». */
export function pideCitaRapida(normalizado: string): boolean {
  return DISPARADOR.test(normalizado);
}

/**
 * Lo que se entiende del mensaje, en cualquier orden. `normalizado` viene de normalizarFrase (sin acentos, minúsculas).
 * Un servicio o barbero que no se reconoce con seguridad queda sin poner y el bot lo pregunta.
 */
export function leerCitaRapida(normalizado: string, servicios: OpcionNombrada[], barberos: OpcionNombrada[]): PedidoCitaRapida {
  const pedido: PedidoCitaRapida = {};
  const servicioId = leerServicio(normalizado, servicios);
  if (servicioId) pedido.servicioId = servicioId;
  const monto = leerMonto(normalizado);
  if (monto !== null) pedido.montoCentavos = monto;
  const barberoId = leerBarberoNombrado(normalizado, barberos);
  if (barberoId) pedido.barberoId = barberoId;
  return pedido;
}

/** «30», «30 bs», «Bs 30», «30 bolivianos», «35.50», «35,5». Toma el primer número con moneda; si no hay, el único número. */
export function leerMonto(normalizado: string): number | null {
  const conMoneda = /(?:\bbs\.?\s*(\d{1,6}(?:[.,]\d{1,2})?)|(\d{1,6}(?:[.,]\d{1,2})?)\s*(?:bs\b|bolivianos?\b|pesos\b|soles\b))/.exec(normalizado);
  const numeros = [...normalizado.matchAll(/(?<![\d:])(\d{1,6}(?:[.,]\d{1,2})?)(?![\d:])/g)].map((m) => m[1]!);
  const texto = conMoneda ? conMoneda[1] ?? conMoneda[2]! : numeros.length === 1 ? numeros[0]! : null;
  if (!texto) return null;
  const centavos = Math.round(Number(texto.replace(",", ".")) * 100);
  return Number.isFinite(centavos) && centavos > 0 && centavos <= MONTO_MAX_CITA_RAPIDA ? centavos : null;
}

/** El servicio nombrado: primero el nombre completo, luego una palabra propia de un solo servicio («corte», «barba»). */
export function leerServicio(normalizado: string, servicios: OpcionNombrada[]): string | undefined {
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ").trim();
  const contiene = (frase: string) => new RegExp(`\\b${frase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?\\b`).test(normalizado);
  const completos = servicios.filter((s) => norm(s.nombre).length > 2 && contiene(norm(s.nombre)));
  // El más largo gana: «corte y barba» antes que «corte».
  if (completos.length) {
    const largo = Math.max(...completos.map((s) => norm(s.nombre).length));
    const mejores = completos.filter((s) => norm(s.nombre).length === largo);
    if (mejores.length === 1) return mejores[0]!.id;
  }
  const palabras = (s: OpcionNombrada) => norm(s.nombre).split(" ").filter((p) => p.length > 3 && !VACIAS.has(p));
  const propios = servicios.filter((s) => palabras(s).some((p) => contiene(p)
    && servicios.filter((o) => palabras(o).includes(p)).length === 1));
  return propios.length === 1 ? propios[0]!.id : undefined;
}

const VACIAS = new Set(["para", "con", "solo", "completo", "clasico", "clasica", "normal", "simple"]);

// ── botones: el pedido viaja en su id ──

const PREFIJO = "cr:";
const CONFIRMAR = "crok:";

/** Botón o fila que sigue el pedido: `cr:<servicio>:<monto>:<barbero>` (vacío lo que falta). */
export function idBotonCitaRapida(p: PedidoCitaRapida): string {
  return `${PREFIJO}${p.servicioId ?? ""}:${p.montoCentavos ?? ""}:${p.barberoId ?? ""}`;
}

/** «Registrar»: lleva un id único que pasa a ser el de la cita, así tocarlo dos veces no registra dos. */
export function idBotonConfirmarCitaRapida(idUnico: string, p: Required<PedidoCitaRapida>): string {
  return `${CONFIRMAR}${idUnico}:${p.servicioId}:${p.montoCentavos}:${p.barberoId}`;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export function leerBotonCitaRapida(id: string | undefined): PedidoCitaRapida | null {
  const m = id ? new RegExp(`^cr:(${UUID})?:(\\d{1,8})?:(${UUID})?$`).exec(id) : null;
  if (!m) return null;
  const pedido: PedidoCitaRapida = {};
  if (m[1]) pedido.servicioId = m[1];
  if (m[2]) {
    const monto = Number(m[2]);
    if (monto <= 0 || monto > MONTO_MAX_CITA_RAPIDA) return null;
    pedido.montoCentavos = monto;
  }
  if (m[3]) pedido.barberoId = m[3];
  return pedido;
}

export function leerBotonConfirmarCitaRapida(id: string | undefined): (Required<PedidoCitaRapida> & { idUnico: string }) | null {
  const m = id ? new RegExp(`^crok:(${UUID}):(${UUID}):(\\d{1,8}):(${UUID})$`).exec(id) : null;
  if (!m) return null;
  const monto = Number(m[3]);
  if (monto <= 0 || monto > MONTO_MAX_CITA_RAPIDA) return null;
  return { idUnico: m[1]!, servicioId: m[2]!, montoCentavos: monto, barberoId: m[4]! };
}

/**
 * «Cancelar» de cada pregunta: también guarda lo que ya se sabe, para juntarlo con lo que el dueño escriba después
 * (ej. el monto, que se escribe y no se toca).
 */
export function idBotonCancelarCitaRapida(p: PedidoCitaRapida): string {
  return `cr-no:${idBotonCitaRapida(p)}`;
}

/** Lo que se sabía cuando se mandó ese «Cancelar» (null si el id no es uno). */
export function leerBotonCancelarCitaRapida(id: string | undefined): PedidoCitaRapida | null {
  return id?.startsWith("cr-no:") ? leerBotonCitaRapida(id.slice(6)) : null;
}

/** Lo que ya se sabe más lo nuevo: lo nuevo gana. */
export function juntarPedido(antes: PedidoCitaRapida, ahora: PedidoCitaRapida): PedidoCitaRapida {
  return { ...antes, ...Object.fromEntries(Object.entries(ahora).filter(([, v]) => v !== undefined)) };
}

/** Lo que falta preguntar, en orden: servicio, monto, barbero. */
export function faltaEnCitaRapida(p: PedidoCitaRapida): "servicio" | "monto" | "barbero" | null {
  if (!p.servicioId) return "servicio";
  if (p.montoCentavos === undefined) return "monto";
  if (!p.barberoId) return "barbero";
  return null;
}
