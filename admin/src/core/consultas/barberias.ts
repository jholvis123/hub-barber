import type { BarberiaAdmin, CambiosBarberiaAdmin, DatosBarberiaAdmin } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { barberiasApi } from "../api/barberias";
import { claves } from "./claves";

export const useBarberias = () => useQuery({ queryKey: claves.barberias, queryFn: barberiasApi.listar });

export const useBarberia = (id: string, opciones: { enabled?: boolean } = {}) =>
  useQuery({ queryKey: claves.barberia(id), queryFn: () => barberiasApi.obtener(id), ...opciones });

export function useCrearBarberia() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (datos: DatosBarberiaAdmin) => barberiasApi.crear(datos),
    onSuccess: (b) => {
      cliente.setQueryData(claves.barberia(b.id), b);
      void cliente.invalidateQueries({ queryKey: claves.barberias, exact: true });
    },
  });
}

export function useActualizarBarberia(id: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (cambios: CambiosBarberiaAdmin) => barberiasApi.actualizar(id, cambios),
    onSuccess: (b) => {
      cliente.setQueryData(claves.barberia(id), b);
      void cliente.invalidateQueries({ queryKey: claves.barberias, exact: true });
      void cliente.invalidateQueries({ queryKey: ["actividad"] });
    },
  });
}

export function useEliminarBarberia(id: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (confirmacion: string) => barberiasApi.eliminar(id, confirmacion),
    onSuccess: () => {
      cliente.setQueryData<BarberiaAdmin[]>(claves.barberias, (lista) => lista?.filter((b) => b.id !== id));
      cliente.removeQueries({ queryKey: claves.barberia(id) });
      void cliente.invalidateQueries({ queryKey: claves.usuarios });
      void cliente.invalidateQueries({ queryKey: ["actividad"] });
    },
  });
}

export function useFotoEntrada(id: string) {
  const cliente = useQueryClient();
  const guardar = (b: BarberiaAdmin) => {
    cliente.setQueryData(claves.barberia(id), b);
    void cliente.invalidateQueries({ queryKey: ["actividad"] });
  };
  const subir = useMutation({ mutationFn: (archivo: File) => barberiasApi.subirFotoEntrada(id, archivo), onSuccess: guardar });
  const quitar = useMutation({ mutationFn: () => barberiasApi.quitarFotoEntrada(id), onSuccess: guardar });
  return { subir, quitar };
}

export const useActividad = (barberiaId?: string) =>
  useQuery({ queryKey: claves.actividad(barberiaId), queryFn: () => barberiasApi.actividad(barberiaId) });
