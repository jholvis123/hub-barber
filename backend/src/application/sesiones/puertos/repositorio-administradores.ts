import type { Rol } from "../../../domain/sesiones/rol.js";
import type { AdministradorAutenticado } from "../dto/administrador.dto.js";

export interface AdministradorGuardado extends AdministradorAutenticado {
  hashContrasena: string;
  activo: boolean;
  versionAcceso?: number;
}

export interface NuevoAdministrador {
  correo: string;
  nombre: string;
  hashContrasena: string;
  rol: Rol;
  barberiaId: string | null;
  barberoId?: string | null;
}

export interface DuenoResumen {
  id: string;
  correo: string;
  nombre: string;
  activo: boolean;
  ultimoIngresoEn: Date | null;
}

export interface RepositorioAdministradores {
  buscarPorCorreo(correo: string): Promise<AdministradorGuardado | null>;
  buscarPorId(id: string): Promise<AdministradorGuardado | null>;
  crear(datos: NuevoAdministrador): Promise<AdministradorAutenticado>;
  cambiarHash(id: string, hashContrasena: string): Promise<void>;
  registrarIngreso(id: string, momento: Date): Promise<void>;
  listarDuenos(barberiaId: string): Promise<DuenoResumen[]>;
  cambiarActivo(id: string, activo: boolean): Promise<void>;
}
