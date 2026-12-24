import type { Rol, RolEquipo } from "../../../domain/sesiones/rol.js";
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

/** Cuenta del equipo de una barbería, para la lista de usuarios del superadmin. */
export interface UsuarioEquipo {
  id: string;
  correo: string;
  nombre: string;
  rol: RolEquipo;
  activo: boolean;
  ultimoIngresoEn: Date | null;
  barberia: { id: string; nombre: string } | null;
  /** Solo para el rol BARBERO. */
  barberoId: string | null;
}

export interface FiltroUsuarios {
  barberiaId?: string;
  rol?: RolEquipo;
}

export interface RepositorioAdministradores {
  buscarPorCorreo(correo: string): Promise<AdministradorGuardado | null>;
  buscarPorId(id: string): Promise<AdministradorGuardado | null>;
  crear(datos: NuevoAdministrador): Promise<AdministradorAutenticado>;
  cambiarHash(id: string, hashContrasena: string): Promise<void>;
  registrarIngreso(id: string, momento: Date): Promise<void>;
  listarDuenos(barberiaId: string): Promise<DuenoResumen[]>;
  cambiarActivo(id: string, activo: boolean): Promise<void>;
  listarEquipo(filtro: FiltroUsuarios): Promise<UsuarioEquipo[]>;
  /** Cambia el acceso y cierra todas sus sesiones abiertas. */
  cambiarActivoCerrandoSesiones(id: string, activo: boolean): Promise<void>;
  /** Borra una cuenta del equipo (nunca un superadmin) con sus sesiones; su rastro en la auditoría queda sin autor. */
  eliminarCuentaEquipo(id: string): Promise<boolean>;
}
