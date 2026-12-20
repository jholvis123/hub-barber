import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sellosApi } from "../api/sellos";
import { claves } from "./claves";

export const useTarjetaDeReserva = (barberiaId: string, reservaId: string) =>
  useQuery({ queryKey: claves.tarjetaReserva(barberiaId, reservaId), queryFn: () => sellosApi.deReserva(barberiaId, reservaId) });

export function useSumarSello(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (clienteId: string) => sellosApi.sumarManual(barberiaId, clienteId),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: claves.clientes(barberiaId) });
      void cliente.invalidateQueries({ queryKey: ["actividad"] });
    },
  });
}
