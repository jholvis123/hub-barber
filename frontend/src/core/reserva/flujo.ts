/** Pasos que ve el cliente. Los de selección vienen de la configuración de la barbería. */
export type PasoFlujo = "barbero" | "servicio" | "hora" | "datos" | "confirmado";

const PASOS_SELECCION = ["barbero", "servicio", "hora"] as const;

/**
 * Arma el flujo a partir de la configuración de la barbería.
 * "barbero" y "hora" son obligatorios; "servicio" es opcional (si no está, se usa el primer servicio del barbero).
 */
export function calcularPasos(pasosBarberia: readonly string[]): PasoFlujo[] {
  const conServicio = pasosBarberia.includes("servicio");
  const seleccion = PASOS_SELECCION.filter((p) => p !== "servicio" || conServicio);
  return [...seleccion, "datos", "confirmado"];
}
