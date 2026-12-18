import type { Rol } from "../../../domain/sesiones/rol.js";

/** Administrador con sesión válida. */
export interface AdministradorAutenticado {
  id: string;
  correo: string;
  nombre: string;
  rol: Rol;
  barberiaId: string | null;
  barberoId?: string | null;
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
