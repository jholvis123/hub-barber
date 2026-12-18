import type { ConsultasAuditoria, EntradaAuditoria, FiltroAuditoria } from "../contratos/consultas-auditoria.js";

/** Últimos cambios hechos en el panel, del más nuevo al más viejo. */
export class ListarAuditoria {
  constructor(private readonly consultas: ConsultasAuditoria) {}

  ejecutar(filtro: Partial<FiltroAuditoria>): Promise<EntradaAuditoria[]> {
    const limite = Math.min(Math.max(filtro.limite ?? 50, 1), 200);
    return this.consultas.listar({ ...filtro, limite });
  }
}
