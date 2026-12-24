import type { CambiosServicioAdmin, DatosServicioAdmin } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { serviciosApi } from "../api/servicios";
import { claves } from "./claves";

export const useServicios = (barberiaId: string) =>
  useQuery({ queryKey: claves.servicios(barberiaId), queryFn: () => serviciosApi.listar(barberiaId) });

/** Tras cambiar servicios, refresca barbería y barberos. */
function useRefrescar(barberiaId: string) {
  const cliente = useQueryClient();
  return () => {
    void cliente.invalidateQueries({ queryKey: claves.barberia(barberiaId) });
    void cliente.invalidateQueries({ queryKey: claves.barberias, exact: true });
    void cliente.invalidateQueries({ queryKey: ["actividad"] });
  };
}

export function useCrearServicio(barberiaId: string) {
  const refrescar = useRefrescar(barberiaId);
  return useMutation({ mutationFn: (datos: DatosServicioAdmin) => serviciosApi.crear(barberiaId, datos), onSuccess: refrescar });
}

export function useActualizarServicio(barberiaId: string) {
  const refrescar = useRefrescar(barberiaId);
  return useMutation({
    mutationFn: ({ id, cambios }: { id: string; cambios: CambiosServicioAdmin }) => serviciosApi.actualizar(barberiaId, id, cambios),
    onSuccess: refrescar,
  });
}

export function useEliminarServicio(barberiaId: string) {
  const cliente = useQueryClient();
  const refrescar = useRefrescar(barberiaId);
  return useMutation({
    mutationFn: (servicioId: string) => serviciosApi.eliminar(barberiaId, servicioId),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: claves.servicios(barberiaId) });
      // Los barberos muestran qué servicios hacen.
      void cliente.invalidateQueries({ queryKey: claves.barberos(barberiaId) });
      refrescar();
    },
  });
}

export function useOrdenarServicios(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => serviciosApi.ordenar(barberiaId, ids),
    onSuccess: (lista) => cliente.setQueryData(claves.servicios(barberiaId), lista),
  });
}

/** Cambio de foto o video pedido en el formulario. */
export type CambioMedia = { archivo: File; inicio: number } | "quitar" | null;

export function useMediaServicio(barberiaId: string) {
  const refrescar = useRefrescar(barberiaId);
  return useMutation({
    mutationFn: ({ id, cambio }: { id: string; cambio: Exclude<CambioMedia, null> }) =>
      cambio === "quitar" ? serviciosApi.quitarMedia(barberiaId, id) : serviciosApi.subirMedia(barberiaId, id, cambio.archivo, cambio.inicio),
    onSuccess: refrescar,
  });
}
