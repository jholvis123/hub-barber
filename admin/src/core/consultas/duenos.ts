import type { DatosDuenoAdmin } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { duenosApi } from "../api/duenos";
import { claves } from "./claves";

export const useDuenos = (barberiaId: string) =>
  useQuery({ queryKey: claves.duenos(barberiaId), queryFn: () => duenosApi.listar(barberiaId) });

export function useCrearDueno(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (datos: DatosDuenoAdmin) => duenosApi.crear(barberiaId, datos),
    onSuccess: () => void cliente.invalidateQueries({ queryKey: claves.duenos(barberiaId) }),
  });
}

export function useCambiarActivoDueno(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ duenoId, activo }: { duenoId: string; activo: boolean }) => duenosApi.cambiarActivo(barberiaId, duenoId, activo),
    onSuccess: () => void cliente.invalidateQueries({ queryKey: claves.duenos(barberiaId) }),
  });
}

export function useEliminarDueno(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (duenoId: string) => duenosApi.eliminar(barberiaId, duenoId),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: claves.duenos(barberiaId) });
      void cliente.invalidateQueries({ queryKey: claves.usuarios });
    },
  });
}
