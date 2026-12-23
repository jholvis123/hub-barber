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
      mutationFn: (cuerpo: { codigo: string; estado: string; phoneNumberId?: string; wabaId: string; coexistencia: boolean; migrarManual?: boolean;
        consentimiento?: { contactos: boolean; historial: boolean } }) =>
        pedirAdmin<{ estado: "pin-requerido" } | undefined>(`${base}/completar`, { metodo: "POST", cuerpo }),
      onSuccess: actualizar,
    }),
    reintentar: useMutation({
      gcTime: 0,
      mutationFn: (cuerpo: { estado: string; pin?: string; migrarManual?: boolean }) =>
        pedirAdmin<{ estado: "pin-requerido" } | undefined>(`${base}/reintentar`, { metodo: "POST", cuerpo }),
      onSuccess: actualizar,
    }),
    cancelar: useMutation({
      mutationFn: (estado: string) => pedirAdmin(`${base}/cancelar`, { metodo: "POST", cuerpo: { estado } }),
    }),
    verificar: useMutation({ mutationFn: () => pedirAdmin(`${ruta(barberiaId)}/verificar`, { metodo: "POST" }) }),
    sincronizar: useMutation({
      mutationFn: (accion: "iniciar" | "retirar") => pedirAdmin(`${base}/sincronizacion`, { metodo: "POST", cuerpo: { accion } }),
      onSuccess: actualizar,
    }),
    desconectar: useMutation({
      mutationFn: () => pedirAdmin<{ estado: "desconectada" | "pendiente-meta" | "compartida" }>(base, { metodo: "DELETE" }),
      onSuccess: actualizar,
    }),
  };
}

export function useGuardarAjustesWhatsapp(barberiaId: string) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (cuerpo: AjustesWhatsappAdmin) => pedirAdmin(ruta(barberiaId), { metodo: "PUT", cuerpo }),
    onSuccess: () => Promise.all([
      cache.invalidateQueries({ queryKey: clave(barberiaId) }),
      cache.invalidateQueries({ queryKey: ["ia-whatsapp", barberiaId] }),
    ]),
  });
}

export function useConexionWhatsapp(barberiaId: string) {
  const cache = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: (cuerpo: DatosConexionWhatsappAdmin | null) => pedirAdmin(`${ruta(barberiaId)}/conexion`,
      cuerpo ? { metodo: "PUT", cuerpo } : { metodo: "DELETE" }),
    onSuccess: () => cache.invalidateQueries({ queryKey: clave(barberiaId) }),
  });
}

export function useLiberarNumeroWhatsapp(barberiaId: string) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (phoneNumberId: string) => pedirAdmin<void>(`${ruta(barberiaId)}/conexion/liberar`, {
      metodo: "POST", cuerpo: { phoneNumberId, confirmar: true },
    }),
    onSuccess: () => Promise.all([
      cache.invalidateQueries({ queryKey: clave(barberiaId) }),
      cache.invalidateQueries({ queryKey: ["ia-whatsapp", barberiaId] }),
    ]),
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
