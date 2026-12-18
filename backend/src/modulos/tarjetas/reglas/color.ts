/** Colores en hex "#RRGGBB". Reglas puras para que las tarjetas siempre sean legibles. */

const PATRON_HEX = /^#[0-9a-f]{6}$/i;

/** Devuelve el color normalizado, o null si no es un hex válido (nunca se pasa basura al render). */
export function colorHex(valor: string | null | undefined): string | null {
  return valor && PATRON_HEX.test(valor.trim()) ? valor.trim().toUpperCase() : null;
}

function canales(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** "rgba(r, g, b, a)" para degradados y transparencias. */
export function conAlfa(hex: string, alfa: number): string {
  const [r, g, b] = canales(hex);
  return `rgba(${r}, ${g}, ${b}, ${alfa})`;
}

/** Texto oscuro o claro según lo claro que sea el fondo (luminancia WCAG). */
export function textoSobre(hex: string): "#111111" | "#FFFFFF" {
  const [r, g, b] = canales(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const luminancia = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminancia > 0.4 ? "#111111" : "#FFFFFF";
}
