import type { Rol } from "../../dominio/objetos-valor/rol.js";

/** Administrador con sesión válida. Lo que el panel puede ver de sí mismo. */
export interface AdministradorAutenticado {
  id: string;
  correo: string;
  nombre: string;
  rol: Rol;
  barberiaId: string | null;
}

export interface SesionIniciada {
  /** Va solo en la cookie; nunca se guarda tal cual. */
  token: string;
  caducaEn: Date;
  administrador: AdministradorAutenticado;
}

export interface SesionValida {
  sesionId: string;
  administrador: AdministradorAutenticado;
}
