import { ESTADOS_QUE_OCUPAN_AGENDA, type EstadoReserva } from "./estado-reserva.js";

/** Lo que el cliente avisa desde "Cómo llegar". */
export const ESTADOS_LLEGADA = ["en_camino", "llego"] as const;
export type EstadoLlegada = (typeof ESTADOS_LLEGADA)[number];

/** Valor guardado -> estado conocido, o null. */
export function aEstadoLlegada(valor: string | null): EstadoLlegada | null {
  return (ESTADOS_LLEGADA as readonly string[]).includes(valor ?? "") ? (valor as EstadoLlegada) : null;
}

/** Solo las citas que siguen en pie admiten avisos. */
export function admiteAvisoLlegada(estado: EstadoReserva): boolean {
  return ESTADOS_QUE_OCUPAN_AGENDA.includes(estado);
}

/** "Ya llegué" no retrocede a "voy en camino". */
export function siguienteLlegada(actual: EstadoLlegada | null, nuevo: EstadoLlegada): EstadoLlegada {
  return actual === "llego" ? "llego" : nuevo;
}
