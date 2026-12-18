import { useLocation } from "react-router";

/** Raíz de las pantallas de una barbería: /mi para el dueño, /caja para el cajero, /barberias/:id para el superadmin. */
export function useRutaBarberia(barberiaId: string): string {
  const { pathname } = useLocation();
  if (pathname === "/mi" || pathname.startsWith("/mi/")) return "/mi";
  if (pathname === "/caja" || pathname.startsWith("/caja/")) return "/caja";
  return `/barberias/${barberiaId}`;
}
