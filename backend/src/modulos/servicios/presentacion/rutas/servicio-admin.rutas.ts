import type { FastifyInstance } from "fastify";
import type { ServicioAdminControlador } from "../controladores/servicio-admin.controlador.js";

export function registrarRutasServicioAdmin(servidor: FastifyInstance, c: ServicioAdminControlador): void {
  servidor.get("/barberias/:barberiaId/servicios", c.listar);
  servidor.post("/barberias/:barberiaId/servicios", c.crear);
  servidor.put("/barberias/:barberiaId/servicios/orden", c.ordenar);
  servidor.patch("/barberias/:barberiaId/servicios/:servicioId", c.actualizar);
}
