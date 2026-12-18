import type { DatosCerrarCita, DatosSalidaCaja, VistaCaja } from "@bar/shared";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { cajaApi } from "../api/caja";
import { claves } from "./claves";

export const useCaja = (barberiaId: string) =>
  useQuery({ queryKey: claves.caja(barberiaId), queryFn: () => cajaApi.ver(barberiaId), refetchInterval: 60_000 });

/** Cobrar mueve la caja, la agenda y los totales del día. */
function refrescar(cliente: QueryClient, barberiaId: string) {
  void cliente.invalidateQueries({ queryKey: claves.caja(barberiaId) });
  void cliente.invalidateQueries({ queryKey: claves.agenda(barberiaId) });
  void cliente.invalidateQueries({ queryKey: ["barberias", barberiaId, "clientes"] });
  void cliente.invalidateQueries({ queryKey: ["actividad"] });
}

export function useCerrarCita(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ reservaId, datos }: { reservaId: string; datos: DatosCerrarCita }) => cajaApi.cerrarCita(barberiaId, reservaId, datos),
    onSuccess: () => refrescar(cliente, barberiaId),
  });
}

/** Las acciones de caja devuelven la caja actualizada: se guarda sin pedirla otra vez. */
function useAccionCaja<T>(barberiaId: string, accion: (datos: T) => Promise<VistaCaja>) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: accion,
    onSuccess: (vista) => {
      cliente.setQueryData(claves.caja(barberiaId), vista);
      void cliente.invalidateQueries({ queryKey: ["actividad"] });
    },
  });
}

export const useAbrirCaja = (barberiaId: string) => useAccionCaja(barberiaId, (inicial: number) => cajaApi.abrir(barberiaId, inicial));
export const useSalidaCaja = (barberiaId: string) => useAccionCaja(barberiaId, (datos: DatosSalidaCaja) => cajaApi.salida(barberiaId, datos));
export const useCerrarCaja = (barberiaId: string) => useAccionCaja(barberiaId, (contado: number) => cajaApi.cerrar(barberiaId, contado));
export const useReabrirCaja = (barberiaId: string) => useAccionCaja(barberiaId, () => cajaApi.reabrir(barberiaId));
