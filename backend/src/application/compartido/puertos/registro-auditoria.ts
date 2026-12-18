import type { Actor } from "../seguridad/actor.js";

export interface EventoAuditoria {
  /** "barberia.crear", "barbero.foto", "sesion.iniciar"... */
  accion: string;
  entidad: string;
  entidadId?: string | null;
  barberiaId?: string | null;
  /** Lo que cambió. */
  detalles?: Record<string, unknown>;
}

/** Bitácora de cambios del panel. */
export interface RegistroAuditoria {
  registrar(actor: Actor | null, evento: EventoAuditoria): Promise<void>;
}
