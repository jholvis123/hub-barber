import type { MensajeEntrante } from "./mensaje-entrante.js";

/** Qué quiere el cliente con su mensaje. */
export type Intencion =
  | { tipo: "reservar" }
  | { tipo: "confirmar"; reservaId: string }
  | { tipo: "cancelar"; reservaId: string };

export type AccionBoton = "confirmar" | "cancelar";

const PATRON_BOTON = /^(confirmar|cancelar):([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i;

/** Id de un botón de respuesta: así, al tocarlo, sabemos la acción y la reserva. */
export function idBoton(accion: AccionBoton, reservaId: string): string {
  return `${accion}:${reservaId}`;
}

/** Botones de reserva -> confirmar o cancelar esa reserva. */
export function interpretarMensaje(mensaje: Pick<MensajeEntrante, "botonId" | "tipo">): Intencion {
  const coincidencia = mensaje.tipo === "boton" && mensaje.botonId?.match(PATRON_BOTON);
  if (coincidencia) {
    const accion = coincidencia[1]!.toLowerCase() as AccionBoton;
    return { tipo: accion, reservaId: coincidencia[2]!.toLowerCase() };
  }
  return { tipo: "reservar" };
}
