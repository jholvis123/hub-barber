import type { VarianteTransicion } from "../../../motion/transiciones/TransicionPasos";

/** Transición entre pasos del tema base. */
export const transicionBase: VarianteTransicion = "deslizar";

/** Configuración de resorte para selecciones (tarjetas, horarios). */
export const resorteSeleccion = { type: "spring", stiffness: 500, damping: 30 } as const;
