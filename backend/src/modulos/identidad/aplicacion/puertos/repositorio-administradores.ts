import type { Rol } from "../../dominio/objetos-valor/rol.js";
import type { AdministradorAutenticado } from "../dto/administrador.dto.js";

export interface AdministradorGuardado extends AdministradorAutenticado {
  hashContrasena: string;
  activo: boolean;
}

export interface NuevoAdministrador {
  correo: string;
  nombre: string;
  hashContrasena: string;
  rol: Rol;
  barberiaId: string | null;
}

export interface RepositorioAdministradores {
  buscarPorCorreo(correo: string): Promise<AdministradorGuardado | null>;
  buscarPorId(id: string): Promise<AdministradorGuardado | null>;
  crear(datos: NuevoAdministrador): Promise<AdministradorAutenticado>;
  cambiarHash(id: string, hashContrasena: string): Promise<void>;
  registrarIngreso(id: string, momento: Date): Promise<void>;
}
