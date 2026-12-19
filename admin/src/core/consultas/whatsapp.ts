import type { AjustesWhatsappAdmin, DatosConexionWhatsappAdmin, MotorWhatsappAdmin, RespuestaSimuladorWhatsapp, SimuladorIaWhatsappAdmin, WhatsappAdmin } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirAdmin } from "../api/cliente";

const ruta = (barberiaId: string) => `/barberias/${barberiaId}/whatsapp`;
const clave = (barberiaId: string) => ["whatsapp", barberiaId] as const;

export function useWhatsapp(barberiaId: string) {
  return useQuery({ queryKey: clave(barberiaId), queryFn: () => pedirAdmin<WhatsappAdmin>(ruta(barberiaId)) });
}

export function useAltaMetaWhatsapp(barberiaId: string) {
  const cache = useQueryClient();
  const base = `${ruta(barberiaId)}/alta-meta`;
  const actualizar = () => cache.invalidateQueries({ queryKey: clave(barberiaId) });
  return {
    iniciar: useMutation({ mutationFn: () => pedirAdmin<{ estado: string }>(base, { metodo: "POST" }) }),
    completar: useMutation({
      gcTime: 0,
      mutationFn: (cuerpo: { codigo: string; estado: string; phoneNumberId: string; wabaId: string; coexistencia: boolean; pin?: string }) =>
        pedirAdmin(`${base}/completar`, { metodo: "POST", cuerpo }),
      onSuccess: actualizar,
    }),
    desconectar: useMutation({
      mutationFn: () => pedirAdmin<{ estado: "desconectada" | "pendiente-meta" }>(base, { metodo: "DELETE" }),
      onSuccess: actualizar,
    }),
  };
}

export function useGuardarAjustesWhatsapp(barberiaId: string) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (cuerpo: AjustesWhatsappAdmin) => pedirAdmin(ruta(barberiaId), { metodo: "PUT", cuerpo }),
    onSuccess: () => cache.invalidateQueries({ queryKey: clave(barberiaId) }),
  });
}

export function useConexionWhatsapp(barberiaId: string) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (cuerpo: DatosConexionWhatsappAdmin | null) => pedirAdmin(`${ruta(barberiaId)}/conexion`,
      cuerpo ? { metodo: "PUT", cuerpo } : { metodo: "DELETE" }),
    onSuccess: () => cache.invalidateQueries({ queryKey: clave(barberiaId) }),
  });
}

export function useSimularWhatsapp(barberiaId: string) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (cuerpo: { sesion: string; texto: string; motor: MotorWhatsappAdmin }) => pedirAdmin<RespuestaSimuladorWhatsapp>(
      `${ruta(barberiaId)}/simular`, { metodo: "POST", cuerpo },
    ),
    onSettled: () => { void cache.invalidateQueries({ queryKey: [...clave(barberiaId), "simulador-ia"] }); },
  });
}

export function useSimuladorIaWhatsapp(barberiaId: string) {
  return useQuery({
    queryKey: [...clave(barberiaId), "simulador-ia"],
    queryFn: () => pedirAdmin<SimuladorIaWhatsappAdmin>(`${ruta(barberiaId)}/simulador-ia`),
  });
}
