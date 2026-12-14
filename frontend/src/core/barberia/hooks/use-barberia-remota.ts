import { useQuery } from "@tanstack/react-query";
import { obtenerBarberia } from "../../api/endpoints/barberias";

/** Carga la barbería por su slug (tema, barberos, servicios). */
export function useBarberiaRemota(slug: string) {
  return useQuery({
    queryKey: ["barberia", slug],
    queryFn: () => obtenerBarberia(slug),
    staleTime: 5 * 60_000,
    retry: (intentos, error) => intentos < 2 && !("estado" in error && error.estado === 404),
  });
}
