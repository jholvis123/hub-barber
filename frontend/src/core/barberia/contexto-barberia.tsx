import type { BarberiaPublica } from "@bar/shared";
import { createContext, useContext, type ReactNode } from "react";

const ContextoBarberia = createContext<BarberiaPublica | null>(null);

export function ProveedorBarberia({ barberia, children }: { barberia: BarberiaPublica; children: ReactNode }) {
  return <ContextoBarberia.Provider value={barberia}>{children}</ContextoBarberia.Provider>;
}

/** La barbería que se está mostrando. Solo se usa dentro de ProveedorBarberia. */
export function useBarberia(): BarberiaPublica {
  const barberia = useContext(ContextoBarberia);
  if (!barberia) throw new Error("useBarberia debe usarse dentro de ProveedorBarberia");
  return barberia;
}
