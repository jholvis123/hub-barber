import { useReducedMotion } from "motion/react";

/** true si el usuario pidió menos animación en su sistema: las animaciones se acortan o se omiten. */
export function useMovimientoReducido(): boolean {
  return useReducedMotion() ?? false;
}
