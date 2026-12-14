import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sesionApi } from "../api/endpoints/sesion";
import { ErrorApiPanel } from "../api/cliente";
import { claves } from "../consultas/claves";

/** Quién está conectado. null = sin sesión. */
export function useSesion() {
  return useQuery({
    queryKey: claves.sesion,
    queryFn: async () => {
      try {
        return (await sesionApi.yo()).administrador;
      } catch (error) {
        if (error instanceof ErrorApiPanel && error.estado === 401) return null;
        throw error;
      }
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useEntrar() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ correo, contrasena }: { correo: string; contrasena: string }) => sesionApi.entrar(correo, contrasena),
    onSuccess: ({ administrador }) => cliente.setQueryData(claves.sesion, administrador),
  });
}

export function useSalir() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (todas: boolean = false) => sesionApi.salir(todas),
    onSettled: () => {
      cliente.clear();
      cliente.setQueryData(claves.sesion, null);
    },
  });
}
