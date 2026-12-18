import type { FastifyReply, FastifyRequest } from "fastify";
import type { ListarAuditoria } from "../../../application/auditoria/casos/listar-auditoria.js";
import { esquemaFiltroAuditoria } from "./auditoria.esquemas.js";

export class AuditoriaControlador {
  constructor(private readonly listarAuditoria: ListarAuditoria) {}

  listar = async (p: FastifyRequest, r: FastifyReply) => r.send(await this.listarAuditoria.ejecutar(esquemaFiltroAuditoria.parse(p.query)));
}
