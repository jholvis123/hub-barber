import type { AccionCita } from "@bar/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { agendaApi, clientesApi } from "../api/endpoints/agenda";

export const useAgenda = (barberiaId: string, filtro: { desde: string; hasta: string; barberoId?: string }) =>
  useQuery({
    queryKey: ["barberias", barberiaId, "agenda", filtro],
    queryFn: () => agendaApi.listar(barberiaId, filtro),
    // Al cambiar de día se mantiene la lista anterior mientras carga: no parpadea.
    placeholderData: keepPreviousData,
    // Llegan reservas nuevas por la web: se refresca sola cada minuto.
    refetchInterval: 60_000,
  });

export function useCambiarEstadoCita(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ reservaId, accion }: { reservaId: string; accion: AccionCita }) => agendaApi.cambiarEstado(barberiaId, reservaId, accion),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: ["barberias", barberiaId, "agenda"] });
      void cliente.invalidateQueries({ queryKey: ["barberias", barberiaId, "clientes"] });
      void cliente.invalidateQueries({ queryKey: ["barberias", barberiaId], exact: true });
      void cliente.invalidateQueries({ queryKey: ["actividad"] });
    },
  });
}

export const useClientes = (barberiaId: string, buscar: string) =>
  useQuery({
    queryKey: ["barberias", barberiaId, "clientes", buscar],
    queryFn: () => clientesApi.listar(barberiaId, buscar),
    placeholderData: keepPreviousData,
  });

export const useCliente = (barberiaId: string, clienteId: string | null) =>
  useQuery({
    queryKey: ["barberias", barberiaId, "clientes", "detalle", clienteId],
    queryFn: () => clientesApi.obtener(barberiaId, clienteId!),
    enabled: clienteId !== null,
  });
