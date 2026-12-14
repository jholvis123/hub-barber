/** "Joaquín Pérez" -> "JP" */
export function iniciales(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/** "Mateo" -> "MATEO" respetando tildes. */
export const mayusculas = (texto: string) => texto.toLocaleUpperCase("es-BO");
