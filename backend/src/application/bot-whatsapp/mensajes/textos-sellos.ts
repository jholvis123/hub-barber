import type { TarjetaClienteAviso } from "../puertos/tarjetas-clientes.js";
import type { MensajeSaliente } from "./mensaje-saliente.js";

/** "●●●●○○": los sellos de la tarjeta, de un vistazo. */
export function filaSellos(t: Pick<TarjetaClienteAviso, "sellos" | "meta">): string {
  const llenos = Math.min(t.sellos, t.meta);
  return "●".repeat(llenos) + "○".repeat(t.meta - llenos);
}

function saludo(t: TarjetaClienteAviso): string {
  const nombre = t.nombre?.trim().split(/\s+/)[0];
  return nombre ? `¡Gracias por venir, ${nombre}!` : "¡Gracias por venir!";
}

/** "Te falta 1 visita para tu corte gratis" o "¡Tu próxima visita: Corte gratis!". */
export function detalleSellos(t: Pick<TarjetaClienteAviso, "faltan" | "premio" | "premioListo">): string {
  if (t.premioListo) return `🎁 ¡Tu próxima visita: ${t.premio}! Muéstrale este mensaje a tu barbero.`;
  const visitas = t.faltan === 1 ? "1 visita" : `${t.faltan} visitas`;
  return `Te ${t.faltan === 1 ? "falta" : "faltan"} ${visitas} para tu premio: ${t.premio.toLowerCase()}.`;
}

/** Aviso al cliente después de sumar un sello. Con imagen, la fila de puntos sobra: los sellos se ven en la tarjeta. */
export function textoSelloSumado(t: TarjetaClienteAviso, barberia: string, conImagen = false): string {
  const lineas = [
    `${saludo(t)} ✂️`,
    `Sumaste un sello en *${barberia}*: llevas *${Math.min(t.sellos, t.meta)}/${t.meta}*.`,
    ...(conImagen ? [] : [filaSellos(t)]),
    "",
    detalleSellos(t),
  ];
  return lineas.join("\n");
}

export function selloSumado(t: TarjetaClienteAviso, barberia: string): MensajeSaliente {
  return { tipo: "texto", texto: textoSelloSumado(t, barberia) };
}

/** Parámetros de la plantilla de sellos: nombre, barbería, "5/6", detalle. */
export function parametrosPlantillaSellos(t: TarjetaClienteAviso, barberia: string): string[] {
  return [t.nombre?.trim().split(/\s+/)[0] || "cliente", barberia, `${Math.min(t.sellos, t.meta)}/${t.meta}`, detalleSellos(t)];
}
