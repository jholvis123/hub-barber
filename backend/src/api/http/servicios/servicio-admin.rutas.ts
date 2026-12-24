import type { FastifyInstance } from "fastify";
import type { ServicioAdminControlador } from "./servicio-admin.controlador.js";

export function registrarRutasServicioAdmin(servidor: FastifyInstance, c: ServicioAdminControlador): void {
  servidor.get("/barberias/:barberiaId/servicios", c.listar);
  servidor.post("/barberias/:barberiaId/servicios", c.crear);
  servidor.put("/barberias/:barberiaId/servicios/orden", c.ordenar);
  servidor.patch("/barberias/:barberiaId/servicios/:servicioId", c.actualizar);
  servidor.delete("/barberias/:barberiaId/servicios/:servicioId", c.eliminar);
  servidor.put("/barberias/:barberiaId/servicios/:servicioId/media", c.subirMedia);
  servidor.delete("/barberias/:barberiaId/servicios/:servicioId/media", c.quitarMedia);
}
