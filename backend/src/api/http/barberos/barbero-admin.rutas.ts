import type { FastifyInstance } from "fastify";
import type { BarberoAdminControlador } from "./barbero-admin.controlador.js";

const base = "/barberias/:barberiaId/barberos";

/** La lista del equipo: también la usa el cajero para filtrar la agenda. */
export function registrarRutaListarBarberos(servidor: FastifyInstance, c: BarberoAdminControlador): void {
  servidor.get(base, c.listar);
}

/** Alta y edición de barberos: SUPERADMIN o el dueño. */
export function registrarRutasBarberoAdmin(servidor: FastifyInstance, c: BarberoAdminControlador): void {
  servidor.post(base, c.crear);
  servidor.put(`${base}/orden`, c.ordenar);
  servidor.get(`${base}/:barberoId`, c.obtener);
  servidor.patch(`${base}/:barberoId`, c.actualizar);
  servidor.delete(`${base}/:barberoId`, c.eliminar);
  servidor.put(`${base}/:barberoId/servicios`, c.asignarServicios);
  servidor.put(`${base}/:barberoId/fotos/:tipo`, c.subirFoto);
  servidor.delete(`${base}/:barberoId/fotos/:tipo`, c.eliminarFoto);
  servidor.get(`${base}/:barberoId/trabajos`, c.listarTrabajos);
  servidor.post(`${base}/:barberoId/trabajos`, c.subirTrabajo);
  servidor.put(`${base}/:barberoId/trabajos/orden`, c.ordenarTrabajos);
  servidor.delete(`${base}/:barberoId/trabajos/:trabajoId`, c.quitarTrabajo);
}
