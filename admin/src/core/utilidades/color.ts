/** Colores de marca: contraste y ajuste para que se lean sobre el fondo oscuro del panel. */

const HEX = /^#([0-9a-f]{6})$/i;
export const FONDO_PANEL_MARCA = "#0B0C10";
/** Acento de la web de reservas cuando la barbería no eligió color (tema Nocturno). */
export const ACENTO_POR_DEFECTO = "#FF6A13";

export function esHex(valor: string | null | undefined): valor is string {
  return typeof valor === "string" && HEX.test(valor);
}

function canales(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function aHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** Luminancia relativa (WCAG). */
export function luminancia(hex: string): number {
  const [r, g, b] = canales(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (claro + 0.05) / (oscuro + 0.05);
}

/** Mezcla con blanco: 0 = el color, 1 = blanco. */
function aclarar(hex: string, cuanto: number): string {
  return aHex(canales(hex).map((c) => c + (255 - c) * cuanto) as [number, number, number]);
}

/** Aclara el color lo justo para que se distinga sobre el fondo (por defecto 3:1, como un botón). */
export function colorVisibleSobre(hex: string, fondo = FONDO_PANEL_MARCA, minimo = 3): string {
  for (let paso = 0; paso <= 20; paso++) {
    const color = aclarar(hex, paso * 0.05);
    if (contraste(color, fondo) >= minimo) return color;
  }
  return "#FFFFFF";
}

/** Texto blanco u oscuro: el que se lea mejor sobre el color. */
export function textoSobre(hex: string): string {
  return contraste("#FFFFFF", hex) >= contraste("#140A02", hex) ? "#FFFFFF" : "#140A02";
}

/** Acento del panel a partir del color de la web de la barbería. */
export function acentoDePanel(colorPrimario: string | null | undefined) {
  const acento = colorVisibleSobre(esHex(colorPrimario) ? colorPrimario.toUpperCase() : ACENTO_POR_DEFECTO);
  return { acento, sobreAcento: textoSobre(acento) };
}
