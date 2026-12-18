import { useLocation } from "react-router";

/** Raíz de las pantallas de una barbería: /mi para el dueño, /barberias/:id para el superadmin. */
export function useRutaBarberia(barberiaId: string): string {
  return useLocation().pathname.startsWith("/mi") ? "/mi" : `/barberias/${barberiaId}`;
}
