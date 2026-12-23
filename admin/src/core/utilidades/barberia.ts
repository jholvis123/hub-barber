/** Temas de la web de reservas (deben coincidir con TEMAS del backend). */
export const TEMAS = [
  { id: "base", nombre: "Base", descripcion: "Claro y directo, funciona para cualquier barbería.", muestra: ["#ffffff", "#1c1d21", "#b8572e"] },
  { id: "editorial", nombre: "Editorial", descripcion: "Tipografía elegante, aire de revista.", muestra: ["#f3eee6", "#2a2522", "#8a6a4a"] },
  { id: "nocturno", nombre: "Nocturno", descripcion: "Oscuro y llamativo, fotos de cuerpo entero.", muestra: ["#0e0f13", "#f2f2f2", "#ff6a13"] },
  { id: "salon", nombre: "Salón", descripcion: "Inmersivo: entras por la fachada, perfiles a pantalla completa con sus trabajos.", muestra: ["#fbf4f1", "#2a1e22", "#b23a62"] },
] as const;

/** Cómo ve el cliente la foto o el video de cada servicio. */
export const ESTILOS_SERVICIOS = [
  { id: "desplegable", nombre: "Desplegable", descripcion: "Al elegir un servicio se abre debajo con su foto o video." },
  { id: "miniatura", nombre: "Miniatura y hoja", descripcion: "Cada servicio muestra una miniatura; al tocarla se ve en grande desde abajo." },
] as const;

/** Fondo de "Elige tu barbero" (tema Nocturno). */
export const ESTILOS_BARBEROS = [
  { id: "clasico", nombre: "Clásico", descripcion: "Foto grande; al cambiar se desliza toda la tarjeta." },
  { id: "marquesina", nombre: "Marquesina", descripcion: "El nombre de la barbería pasa en filas gigantes detrás." },
  { id: "cintas", nombre: "Cintas cruzadas", descripcion: "Dos cintas inclinadas con el nombre, estilo urbano." },
  { id: "anillo", nombre: "Anillo", descripcion: "El nombre gira en un círculo con un halo de luz." },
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

/** Texto de un input de precio -> número en Bs. */
export function entradaAPrecio(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null;
  return Number(limpio);
}
