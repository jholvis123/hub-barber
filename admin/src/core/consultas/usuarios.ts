import type { DatosUsuarioPanel } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FiltroUsuarios, usuariosApi } from "../api/usuarios";
import { claves } from "./claves";

export const useUsuarios = (filtro: FiltroUsuarios) =>
  useQuery({ queryKey: [...claves.usuarios, filtro], queryFn: () => usuariosApi.listar(filtro) });

function useAlCambiar() {
  const cliente = useQueryClient();
  return () => {
    void cliente.invalidateQueries({ queryKey: claves.usuarios });
    // Las fichas de dueños y barberos también muestran el acceso.
    void cliente.invalidateQueries({ queryKey: ["barberias"] });
  };
}

export function useCrearUsuario() {
  const alCambiar = useAlCambiar();
  return useMutation({ mutationFn: (datos: DatosUsuarioPanel) => usuariosApi.crear(datos), onSuccess: alCambiar });
}

export function useEliminarUsuario() {
  const alCambiar = useAlCambiar();
  return useMutation({ mutationFn: (id: string) => usuariosApi.eliminar(id), onSuccess: alCambiar });
}

export function useCambiarActivoUsuario() {
  const alCambiar = useAlCambiar();
  return useMutation({
    mutationFn: ({ id, activo }: { id: string; activo: boolean }) => usuariosApi.cambiarActivo(id, activo),
    onSuccess: alCambiar,
  });
}
