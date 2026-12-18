import type { FastifyInstance } from "fastify";
import type { CajaAdminControlador } from "./caja-admin.controlador.js";

/** Cobros y caja del día: dueño, cajero y superadmin (los permisos finos los aplica el caso de uso). */
export function registrarRutasCajaAdmin(servidor: FastifyInstance, c: CajaAdminControlador): void {
  servidor.post("/barberias/:barberiaId/reservas/:reservaId/cobro", c.cerrarCita);
  servidor.get("/barberias/:barberiaId/caja", c.ver);
  servidor.post("/barberias/:barberiaId/caja/abrir", c.abrir);
  servidor.post("/barberias/:barberiaId/caja/salidas", c.salida);
  servidor.post("/barberias/:barberiaId/caja/cerrar", c.cerrar);
  servidor.post("/barberias/:barberiaId/caja/reabrir", c.reabrir);
}
