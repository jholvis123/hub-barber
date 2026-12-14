import type { FastifyInstance } from "fastify";
import type { AuditoriaControlador } from "../controladores/auditoria.controlador.js";

export function registrarRutasAuditoria(servidor: FastifyInstance, c: AuditoriaControlador): void {
  servidor.get("/auditoria", c.listar);
}
