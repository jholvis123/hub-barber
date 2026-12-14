import type { FastifyInstance } from "fastify";
import type { AgendaAdminControlador } from "../controladores/agenda-admin.controlador.js";

export function registrarRutasAgendaAdmin(servidor: FastifyInstance, c: AgendaAdminControlador): void {
  servidor.get("/barberias/:barberiaId/reservas", c.listar);
  servidor.post("/barberias/:barberiaId/reservas/:reservaId/estado", c.cambiarEstado);
}
