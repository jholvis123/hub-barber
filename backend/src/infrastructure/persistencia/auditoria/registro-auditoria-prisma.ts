import type { Logger } from "pino";
import type { Actor } from "../../../application/compartido/seguridad/actor.js";
import type { EventoAuditoria, RegistroAuditoria } from "../../../application/compartido/puertos/registro-auditoria.js";
import type { BaseDatos } from "../prisma.js";

export class RegistroAuditoriaPrisma implements RegistroAuditoria {
  constructor(
    private readonly db: BaseDatos,
    private readonly logger: Logger,
  ) {}

  async registrar(actor: Actor | null, evento: EventoAuditoria): Promise<void> {
    try {
      await this.db.registroAuditoria.create({
        data: {
          administradorId: actor?.administradorId ?? null,
          ip: actor?.ip ?? null,
          accion: evento.accion,
          entidad: evento.entidad,
          entidadId: evento.entidadId ?? null,
          barberiaId: evento.barberiaId ?? null,
          detalles: JSON.parse(JSON.stringify(evento.detalles ?? {})),
        },
      });
    } catch (error) {
      this.logger.error({ err: error, accion: evento.accion }, "No se pudo registrar la auditoría");
    }
  }
}
