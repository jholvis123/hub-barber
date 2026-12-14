import type { Actor } from "../dto/actor.js";

export interface EventoAuditoria {
  /** "barberia.crear", "barbero.foto", "sesion.iniciar"... */
  accion: string;
  entidad: string;
  entidadId?: string | null;
  barberiaId?: string | null;
  /** Lo que cambió. Nunca contraseñas ni tokens. */
  detalles?: Record<string, unknown>;
}

/** Bitácora de cambios del panel. Registrar nunca debe romper la operación principal. */
export interface RegistroAuditoria {
  registrar(actor: Actor | null, evento: EventoAuditoria): Promise<void>;
}
