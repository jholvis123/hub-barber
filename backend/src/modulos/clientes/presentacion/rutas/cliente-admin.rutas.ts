import type { FastifyInstance } from "fastify";
import type { ClienteAdminControlador } from "../controladores/cliente-admin.controlador.js";

export function registrarRutasClienteAdmin(servidor: FastifyInstance, c: ClienteAdminControlador): void {
  servidor.get("/barberias/:barberiaId/clientes", c.listar);
  servidor.get("/barberias/:barberiaId/clientes/:clienteId", c.obtener);
}
