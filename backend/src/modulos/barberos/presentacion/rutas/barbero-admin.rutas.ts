import type { FastifyInstance } from "fastify";
import type { BarberoAdminControlador } from "../controladores/barbero-admin.controlador.js";

export function registrarRutasBarberoAdmin(servidor: FastifyInstance, c: BarberoAdminControlador): void {
  const base = "/barberias/:barberiaId/barberos";
  servidor.get(base, c.listar);
  servidor.post(base, c.crear);
  servidor.put(`${base}/orden`, c.ordenar);
  servidor.get(`${base}/:barberoId`, c.obtener);
  servidor.patch(`${base}/:barberoId`, c.actualizar);
  servidor.put(`${base}/:barberoId/servicios`, c.asignarServicios);
  servidor.put(`${base}/:barberoId/fotos/:tipo`, c.subirFoto);
  servidor.delete(`${base}/:barberoId/fotos/:tipo`, c.eliminarFoto);
}
