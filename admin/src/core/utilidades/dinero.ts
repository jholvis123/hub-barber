import { entradaAPrecio } from "./barberia";

/** Texto de un input de dinero -> centavos (null si no es un monto válido). "45,5" -> 4550 */
export function entradaACentavos(texto: string): number | null {
  const unidades = entradaAPrecio(texto);
  return unidades === null ? null : Math.round(unidades * 100);
}

/** Centavos -> "Bs 45,50", igual que lo formatea el servidor. */
export function formatearDinero(centavos: number, moneda = "BOB"): string {
  const redondo = centavos % 100 === 0;
  return new Intl.NumberFormat("es-BO", {
    style: "currency",
    currency: moneda,
    minimumFractionDigits: redondo ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(centavos / 100);
}
