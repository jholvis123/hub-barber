import type { BaseDatos } from "../../../compartido/infra/base-datos/prisma.js";
import type { ConsultasAuditoria, EntradaAuditoria, FiltroAuditoria } from "../contratos/consultas-auditoria.js";

export class ConsultasAuditoriaPrisma implements ConsultasAuditoria {
  constructor(private readonly db: BaseDatos) {}

  async listar({ barberiaId, antesDe, limite }: FiltroAuditoria): Promise<EntradaAuditoria[]> {
    const filas = await this.db.registroAuditoria.findMany({
      where: { ...(barberiaId ? { barberiaId } : {}), ...(antesDe ? { creadoEn: { lt: antesDe } } : {}) },
      orderBy: { creadoEn: "desc" },
      take: limite,
      include: { administrador: { select: { id: true, nombre: true, correo: true } } },
    });
    return filas.map(({ administradorId: _a, creadoEn, ...f }) => ({ ...f, creadoEn: creadoEn.toISOString() }));
  }
}
