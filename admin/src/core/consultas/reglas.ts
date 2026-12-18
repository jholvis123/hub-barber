import type { ReglasBarberia } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { reglasApi } from "../api/reglas";
import { claves } from "./claves";

export const useReglas = (barberiaId: string) =>
  useQuery({ queryKey: claves.reglas(barberiaId), queryFn: () => reglasApi.obtener(barberiaId) });

export function useGuardarReglas(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (reglas: ReglasBarberia) => reglasApi.guardar(barberiaId, reglas),
    onSuccess: (reglas) => {
      cliente.setQueryData(claves.reglas(barberiaId), reglas);
      void cliente.invalidateQueries({ queryKey: ["actividad"] });
    },
  });
}
