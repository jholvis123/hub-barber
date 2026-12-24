import type { DatosCerrarPeriodo, DatosDevolucion, MetodoPagoBarbero, RangoTrabajo } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pagosApi } from "../api/pagos";
import { claves } from "./claves";

export const usePagosEquipo = (barberiaId: string, desde?: string) =>
  useQuery({ queryKey: claves.pagos(barberiaId, desde), queryFn: () => pagosApi.equipo(barberiaId, desde) });

export const useMiTrabajo = (rango: RangoTrabajo) =>
  useQuery({ queryKey: claves.miTrabajo(rango), queryFn: () => pagosApi.miTrabajo(rango), refetchInterval: 2 * 60_000 });

export const useMisPagos = () => useQuery({ queryKey: claves.misPagos, queryFn: pagosApi.misPagos, refetchInterval: 5 * 60_000 });

const todosLosPagos = (barberiaId: string) => ["barberias", barberiaId, "pagos"] as const;

export function useCerrarPeriodo(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (datos: DatosCerrarPeriodo) => pagosApi.cerrar(barberiaId, datos),
    onSuccess: (vista) => {
      void cliente.invalidateQueries({ queryKey: todosLosPagos(barberiaId) });
      cliente.setQueryData(claves.pagos(barberiaId, vista.periodo.desde), vista);
      void cliente.invalidateQueries({ queryKey: ["actividad"] });
    },
  });
}

export function useMarcarPagada(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ liquidacionId, metodo }: { liquidacionId: string; metodo: MetodoPagoBarbero }) => pagosApi.pagada(barberiaId, liquidacionId, metodo),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: todosLosPagos(barberiaId) });
      void cliente.invalidateQueries({ queryKey: ["actividad"] });
    },
  });
}

/** Devolver mueve la caja (si fue en efectivo), la agenda y lo que va ganando el barbero. */
export function useDevolver(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ reservaId, datos }: { reservaId: string; datos: DatosDevolucion }) => pagosApi.devolver(barberiaId, reservaId, datos),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: claves.caja(barberiaId) });
      void cliente.invalidateQueries({ queryKey: claves.agenda(barberiaId) });
      void cliente.invalidateQueries({ queryKey: todosLosPagos(barberiaId) });
      void cliente.invalidateQueries({ queryKey: ["actividad"] });
    },
  });
}
