import type { FastifyInstance } from "fastify";
import type { DevolucionAdminControlador } from "./devolucion-admin.controlador.js";

/** Devolver dinero de una cita cobrada: según el permiso "registrarDevolucion" de cada rol. */
export function registrarRutasDevolucionAdmin(servidor: FastifyInstance, c: DevolucionAdminControlador): void {
  servidor.post("/barberias/:barberiaId/reservas/:reservaId/devolucion", c.registrar);
}
