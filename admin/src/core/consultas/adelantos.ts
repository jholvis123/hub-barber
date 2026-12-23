import type { AjustesAdelantoAdmin, CuentaCobroAdmin, FiltroPagosAdelanto } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adelantosApi } from "../api/adelantos";
import { claves } from "./claves";

export const useCuentaCobro = (barberiaId: string) =>
  useQuery({ queryKey: claves.cuentaCobro(barberiaId), queryFn: () => adelantosApi.obtener(barberiaId) });

/** Los comprobantes llegan por WhatsApp en cualquier momento: se revisa cada minuto. */
export const usePagosAdelanto = (barberiaId: string, filtro: FiltroPagosAdelanto) =>
  useQuery({ queryKey: claves.pagosAdelanto(barberiaId, filtro), queryFn: () => adelantosApi.pagos(barberiaId, filtro), refetchInterval: 60_000 });

function useAccionCuenta<T>(barberiaId: string, accion: (datos: T) => Promise<CuentaCobroAdmin>) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: accion,
    onSuccess: (cuenta) => {
      cliente.setQueryData(claves.cuentaCobro(barberiaId), cuenta);
      void cliente.invalidateQueries({ queryKey: ["actividad"] });
    },
  });
}

export const useGuardarAdelanto = (barberiaId: string) =>
  useAccionCuenta(barberiaId, (ajustes: AjustesAdelantoAdmin) => adelantosApi.guardar(barberiaId, ajustes));
export const useSubirQrCobro = (barberiaId: string) => useAccionCuenta(barberiaId, (archivo: File) => adelantosApi.subirQr(barberiaId, archivo));
export const useQuitarQrCobro = (barberiaId: string) => useAccionCuenta(barberiaId, () => adelantosApi.quitarQr(barberiaId));

/** Aprobar confirma la cita: mueve la agenda, la caja y la bandeja. */
export function useRevisarAdelanto(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ pagoId, aprobado }: { pagoId: string; aprobado: boolean }) => adelantosApi.revisar(barberiaId, pagoId, aprobado),
    onSettled: () => {
      void cliente.invalidateQueries({ queryKey: ["barberias", barberiaId, "adelantos"] });
      void cliente.invalidateQueries({ queryKey: claves.agenda(barberiaId) });
      void cliente.invalidateQueries({ queryKey: claves.caja(barberiaId) });
      void cliente.invalidateQueries({ queryKey: ["actividad"] });
    },
  });
}
