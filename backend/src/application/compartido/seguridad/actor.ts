import type { Rol } from "../../../domain/sesiones/rol.js";

/** Quién hace una operación del panel; se anota en la auditoría. */
export interface Actor {
  administradorId: string;
  ip: string | null;
  /** Rol con el que actúa; decide los permisos por barbería. */
  rol?: Rol;
}
