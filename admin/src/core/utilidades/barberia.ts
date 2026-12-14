/** Temas de la web de reservas (deben coincidir con TEMAS del backend). */
export const TEMAS = [
  { id: "base", nombre: "Base", descripcion: "Claro y directo, funciona para cualquier barbería.", muestra: ["#ffffff", "#1c1d21", "#b8572e"] },
  { id: "editorial", nombre: "Editorial", descripcion: "Tipografía elegante, aire de revista.", muestra: ["#f3eee6", "#2a2522", "#8a6a4a"] },
  { id: "nocturno", nombre: "Nocturno", descripcion: "Oscuro y llamativo, fotos de cuerpo entero.", muestra: ["#0e0f13", "#f2f2f2", "#ff6a13"] },
] as const;

export const ZONAS_HORARIAS = [{ id: "America/La_Paz", nombre: "Bolivia (La Paz, UTC−4)" }] as const;

/** "Barbería El Señor" -> "barberia-el-senor" */
export function sugerirSlug(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Centavos -> texto para un input numérico: 4550 -> "45.5" */
export const centavosAEntrada = (centavos: number) => String(centavos / 100);

/** Texto de un input de precio -> número en Bs. Acepta coma decimal. null si no es válido. */
export function entradaAPrecio(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null;
  return Number(limpio);
}
