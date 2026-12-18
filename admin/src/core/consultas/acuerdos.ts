import type { AcuerdoPagoDatos } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { acuerdosApi } from "../api/acuerdos";
import { claves } from "./claves";

export const useAcuerdo = (barberiaId: string, barberoId: string) =>
  useQuery({ queryKey: claves.acuerdo(barberiaId, barberoId), queryFn: () => acuerdosApi.obtener(barberiaId, barberoId) });

export function useGuardarAcuerdo(barberiaId: string, barberoId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (acuerdo: AcuerdoPagoDatos) => acuerdosApi.guardar(barberiaId, barberoId, acuerdo),
    onSuccess: (acuerdos) => {
      cliente.setQueryData(claves.acuerdo(barberiaId, barberoId), acuerdos);
      void cliente.invalidateQueries({ queryKey: ["actividad"] });
    },
  });
}
