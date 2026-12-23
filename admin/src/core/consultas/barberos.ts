import type { BarberoAdmin, CambiosBarberoAdmin, DatosBarberoAdmin, FranjaHorario, TipoFotoBarbero, TrabajoPublico } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { barberosApi } from "../api/barberos";
import { claves } from "./claves";

export const useBarberos = (barberiaId: string) =>
  useQuery({ queryKey: claves.barberos(barberiaId), queryFn: () => barberosApi.listar(barberiaId) });

export const useBarbero = (barberiaId: string, barberoId: string) =>
  useQuery({ queryKey: claves.barbero(barberiaId, barberoId), queryFn: () => barberosApi.obtener(barberiaId, barberoId) });

function useRefrescarBarberos(barberiaId: string) {
  const cliente = useQueryClient();
  return () => {
    void cliente.invalidateQueries({ queryKey: claves.barberos(barberiaId), exact: true });
    void cliente.invalidateQueries({ queryKey: claves.servicios(barberiaId) });
    void cliente.invalidateQueries({ queryKey: claves.barberia(barberiaId), exact: true });
    void cliente.invalidateQueries({ queryKey: claves.barberias, exact: true });
    void cliente.invalidateQueries({ queryKey: ["actividad"] });
  };
}

/** Guarda el barbero devuelto por la API en su caché y refresca listas y totales. */
function useGuardarBarbero(barberiaId: string) {
  const cliente = useQueryClient();
  const refrescar = useRefrescarBarberos(barberiaId);
  return (b: BarberoAdmin) => {
    cliente.setQueryData(claves.barbero(barberiaId, b.id), b);
    cliente.setQueryData<BarberoAdmin[]>(claves.barberos(barberiaId), (lista) => lista?.map((anterior) => anterior.id === b.id ? b : anterior));
    refrescar();
  };
}

export function useCrearBarbero(barberiaId: string) {
  const guardar = useGuardarBarbero(barberiaId);
  return useMutation({ mutationFn: (datos: DatosBarberoAdmin) => barberosApi.crear(barberiaId, datos), onSuccess: guardar });
}

export function useActualizarBarbero(barberiaId: string, barberoId: string) {
  const guardar = useGuardarBarbero(barberiaId);
  return useMutation({ mutationFn: (cambios: CambiosBarberoAdmin) => barberosApi.actualizar(barberiaId, barberoId, cambios), onSuccess: guardar });
}

export function useEliminarBarbero(barberiaId: string, barberoId: string) {
  const cliente = useQueryClient();
  const refrescar = useRefrescarBarberos(barberiaId);
  return useMutation({
    mutationFn: () => barberosApi.eliminar(barberiaId, barberoId),
    onSuccess: () => {
      cliente.setQueryData<BarberoAdmin[]>(claves.barberos(barberiaId), (lista) => lista?.filter((b) => b.id !== barberoId));
      cliente.removeQueries({ queryKey: claves.barbero(barberiaId, barberoId) });
      refrescar();
    },
  });
}

export function useAsignarServicios(barberiaId: string, barberoId: string) {
  const guardar = useGuardarBarbero(barberiaId);
  return useMutation({ mutationFn: (ids: string[]) => barberosApi.asignarServicios(barberiaId, barberoId, ids), onSuccess: guardar });
}

export function useFotoBarbero(barberiaId: string, barberoId: string) {
  const guardar = useGuardarBarbero(barberiaId);
  const subir = useMutation({
    mutationFn: ({ tipo, archivo }: { tipo: TipoFotoBarbero; archivo: File }) => barberosApi.subirFoto(barberiaId, barberoId, tipo, archivo),
    onSuccess: guardar,
  });
  const quitar = useMutation({ mutationFn: (tipo: TipoFotoBarbero) => barberosApi.quitarFoto(barberiaId, barberoId, tipo), onSuccess: guardar });
  return { subir, quitar };
}

/** Portafolio del barbero: cada cambio devuelve la lista completa. */
export function useTrabajosBarbero(barberiaId: string, barberoId: string) {
  const cliente = useQueryClient();
  const clave = [...claves.barbero(barberiaId, barberoId), "trabajos"];
  const lista = useQuery({ queryKey: clave, queryFn: () => barberosApi.trabajos(barberiaId, barberoId) });
  const guardar = (trabajos: TrabajoPublico[]) => cliente.setQueryData(clave, trabajos);
  const subir = useMutation({
    mutationFn: ({ archivo, titulo }: { archivo: File; titulo: string }) => barberosApi.subirTrabajo(barberiaId, barberoId, archivo, titulo),
    onSuccess: guardar,
  });
  const quitar = useMutation({ mutationFn: (trabajoId: string) => barberosApi.quitarTrabajo(barberiaId, barberoId, trabajoId), onSuccess: guardar });
  const ordenar = useMutation({ mutationFn: (ids: string[]) => barberosApi.ordenarTrabajos(barberiaId, barberoId, ids), onSuccess: guardar });
  return { lista, subir, quitar, ordenar };
}

export function useOrdenarBarberos(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => barberosApi.ordenar(barberiaId, ids),
    onSuccess: (lista) => cliente.setQueryData(claves.barberos(barberiaId), lista),
  });
}

export const useHorario = (barberiaId: string, barberoId: string) =>
  useQuery({ queryKey: claves.horario(barberiaId, barberoId), queryFn: () => barberosApi.horario(barberiaId, barberoId) });

export function useGuardarHorario(barberiaId: string, barberoId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (franjas: FranjaHorario[]) => barberosApi.guardarHorario(barberiaId, barberoId, franjas),
    onSuccess: (h) => {
      cliente.setQueryData(claves.horario(barberiaId, barberoId), h);
      void cliente.invalidateQueries({ queryKey: claves.barbero(barberiaId, barberoId), exact: true });
      void cliente.invalidateQueries({ queryKey: claves.barberos(barberiaId), exact: true });
    },
  });
}

export const useBloqueos = (barberiaId: string, barberoId: string) =>
  useQuery({ queryKey: claves.bloqueos(barberiaId, barberoId), queryFn: () => barberosApi.bloqueos(barberiaId, barberoId) });

export function useBloqueosMutaciones(barberiaId: string, barberoId: string) {
  const cliente = useQueryClient();
  const refrescar = () => void cliente.invalidateQueries({ queryKey: claves.bloqueos(barberiaId, barberoId) });
  const crear = useMutation({
    mutationFn: (datos: { inicio: string; fin: string; motivo?: string | null }) => barberosApi.crearBloqueo(barberiaId, barberoId, datos),
    onSuccess: refrescar,
  });
  const eliminar = useMutation({ mutationFn: (id: string) => barberosApi.eliminarBloqueo(barberiaId, barberoId, id), onSuccess: refrescar });
  return { crear, eliminar };
}
