import type { CambiosServicioAdmin, DatosServicioAdmin } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { serviciosApi } from "../api/endpoints/servicios";
import { claves } from "./claves";

export const useServicios = (barberiaId: string) =>
  useQuery({ queryKey: claves.servicios(barberiaId), queryFn: () => serviciosApi.listar(barberiaId) });

/** Tras cualquier cambio en servicios se refresca la barbería (totales) y los barberos (servicios asignados). */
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

export function useOrdenarServicios(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => serviciosApi.ordenar(barberiaId, ids),
    onSuccess: (lista) => cliente.setQueryData(claves.servicios(barberiaId), lista),
  });
}
