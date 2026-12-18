/** Cómo se presenta al barbero en "Elige tu barbero" (tema Nocturno). */
export const ESTILOS_BARBEROS = ["clasico", "marquesina", "cintas", "anillo"] as const;
export type EstiloBarberos = (typeof ESTILOS_BARBEROS)[number];

/** Valor guardado -> estilo conocido (por defecto "clasico"). */
export function aEstiloBarberos(valor: string): EstiloBarberos {
  return (ESTILOS_BARBEROS as readonly string[]).includes(valor) ? (valor as EstiloBarberos) : "clasico";
}
