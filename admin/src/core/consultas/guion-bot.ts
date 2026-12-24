import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { guionApi, type ContenidoGuion, type FichaBot } from "../api/guion-bot";
import { claves } from "./claves";

export const useGuion = () => useQuery({ queryKey: claves.guion, queryFn: guionApi.obtener });
export const useVersionesGuion = () => useQuery({ queryKey: claves.guionVersiones, queryFn: guionApi.versiones });
export const useNoEntendidas = () => useQuery({ queryKey: claves.noEntendidas, queryFn: guionApi.noEntendidas });
export const useEstadoFichas = () => useQuery({ queryKey: claves.fichasBot, queryFn: guionApi.fichas });
export const useFichaBot = (barberiaId: string) => useQuery({ queryKey: claves.fichaBot(barberiaId), queryFn: () => guionApi.ficha(barberiaId) });
export const useRecordatorioRedes = (barberiaId: string) =>
  useQuery({ queryKey: [...claves.fichaBot(barberiaId), "recordatorio-redes"], queryFn: () => guionApi.recordatorioRedes(barberiaId) });

function useRefrescarGuion() {
  const cliente = useQueryClient();
  return () => {
    void cliente.invalidateQueries({ queryKey: ["guion-bot"] });
    void cliente.invalidateQueries({ queryKey: ["actividad"] });
  };
}

export function useGuardarGuion() {
  const refrescar = useRefrescarGuion();
  return useMutation({ mutationFn: (c: ContenidoGuion) => guionApi.guardar(c), onSuccess: refrescar });
}
export function useDescartarGuion() {
  const refrescar = useRefrescarGuion();
  return useMutation({ mutationFn: guionApi.descartar, onSuccess: refrescar });
}
export function usePublicarGuion() {
  const refrescar = useRefrescarGuion();
  return useMutation({ mutationFn: (nota: string | null) => guionApi.publicar(nota), onSuccess: refrescar });
}
export function useRestaurarGuion() {
  const refrescar = useRefrescarGuion();
  return useMutation({ mutationFn: (v: number) => guionApi.restaurar(v), onSuccess: refrescar });
}
export function useProbarGuion() {
  return useMutation({ mutationFn: (c?: ContenidoGuion) => guionApi.probar(c) });
}
export function useAsignarNoEntendida() {
  const refrescar = useRefrescarGuion();
  return useMutation({ mutationFn: (e: { normalizado: string; situacion: string; frase: string }) => guionApi.asignar(e.normalizado, e.situacion, e.frase),
    onSuccess: refrescar });
}
export function useIgnorarNoEntendida() {
  const refrescar = useRefrescarGuion();
  return useMutation({ mutationFn: (normalizado: string) => guionApi.ignorar(normalizado), onSuccess: refrescar });
}
export function useGuardarFichaBot(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (f: FichaBot) => guionApi.guardarFicha(barberiaId, f),
    onSuccess: (r) => {
      cliente.setQueryData(claves.fichaBot(barberiaId), r);
      void cliente.invalidateQueries({ queryKey: claves.fichasBot });
    },
  });
}
