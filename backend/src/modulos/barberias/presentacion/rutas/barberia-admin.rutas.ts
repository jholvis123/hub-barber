import type { FastifyInstance } from "fastify";
import type { BarberiaAdminControlador } from "../controladores/barberia-admin.controlador.js";

/** Bajo /api/admin, con sesión de SUPERADMIN. */
export function registrarRutasBarberiaAdmin(servidor: FastifyInstance, c: BarberiaAdminControlador): void {
  servidor.get("/barberias", c.listar);
  servidor.post("/barberias", c.crear);
  servidor.get("/barberias/:barberiaId", c.obtener);
  servidor.patch("/barberias/:barberiaId", c.actualizar);
}
