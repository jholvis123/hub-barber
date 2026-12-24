import type { DatosUsuarioPanel, RolEquipo, UsuarioPanel } from "@bar/shared";
import { pedirAdmin } from "./cliente";

export interface FiltroUsuarios {
  barberiaId?: string;
  rol?: RolEquipo;
}

export const usuariosApi = {
  listar: (filtro: FiltroUsuarios = {}) => {
    const consulta = new URLSearchParams(Object.entries(filtro).filter(([, v]) => v) as [string, string][]).toString();
    return pedirAdmin<UsuarioPanel[]>(`/usuarios${consulta ? `?${consulta}` : ""}`);
  },
  crear: (datos: DatosUsuarioPanel) => pedirAdmin<{ id: string }>("/usuarios", { metodo: "POST", cuerpo: datos }),
  eliminar: (id: string) => pedirAdmin<void>(`/usuarios/${id}`, { metodo: "DELETE" }),
  cambiarActivo: (id: string, activo: boolean) => pedirAdmin<void>(`/usuarios/${id}`, { metodo: "PATCH", cuerpo: { activo } }),
};
