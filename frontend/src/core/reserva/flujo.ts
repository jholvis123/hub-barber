/** Pasos que ve el cliente. */
export type PasoFlujo = "barbero" | "servicio" | "hora" | "datos" | "confirmado";

const PASOS_SELECCION = ["barbero", "servicio", "hora"] as const;

/** Arma el flujo a partir de la configuración de la barbería. */
export function calcularPasos(pasosBarberia: readonly string[]): PasoFlujo[] {
  const conServicio = pasosBarberia.includes("servicio");
  const seleccion = PASOS_SELECCION.filter((p) => p !== "servicio" || conServicio);
  return [...seleccion, "datos", "confirmado"];
}
