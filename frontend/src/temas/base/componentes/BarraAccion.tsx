import type { ReactNode } from "react";

/** Zona inferior fija con la acción principal del paso. */
export function BarraAccion({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 mt-auto bg-gradient-to-t from-fondo via-fondo to-transparent px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  );
}
