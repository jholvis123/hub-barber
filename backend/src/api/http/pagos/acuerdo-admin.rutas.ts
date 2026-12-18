import type { FastifyInstance } from "fastify";
import type { AcuerdoAdminControlador } from "./acuerdo-admin.controlador.js";

/** El acuerdo de pago de un barbero: dueño (según permisos) y superadmin. */
export function registrarRutasAcuerdoAdmin(servidor: FastifyInstance, c: AcuerdoAdminControlador): void {
  servidor.get("/barberias/:barberiaId/barberos/:barberoId/acuerdo", c.obtener);
  servidor.put("/barberias/:barberiaId/barberos/:barberoId/acuerdo", c.guardar);
}
