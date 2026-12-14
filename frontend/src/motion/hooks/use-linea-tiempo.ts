import gsap from "gsap";
import { useLayoutEffect, useRef, type DependencyList, type RefObject } from "react";

/**
 * Crea una línea de tiempo GSAP limitada a un contenedor y la limpia al desmontar.
 * Los selectores dentro de `construir` solo buscan dentro del contenedor.
 */
export function useLineaTiempo<T extends HTMLElement>(
  construir: (tl: gsap.core.Timeline, contenedor: T) => void,
  dependencias: DependencyList = [],
): RefObject<T | null> {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const contenedor = ref.current;
    if (!contenedor) return;
    const contexto = gsap.context(() => {
      const tl = gsap.timeline();
      construir(tl, contenedor);
    }, contenedor);
    return () => contexto.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencias);
  return ref;
}
