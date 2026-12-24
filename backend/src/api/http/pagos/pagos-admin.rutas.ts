import type { FastifyInstance } from "fastify";
import { requerirRol } from "../sesiones/requerir-administrador.js";
import type { PagosAdminControlador } from "./pagos-admin.controlador.js";

/** Liquidación del equipo: dueño y superadmin. */
export function registrarRutasPagosAdmin(servidor: FastifyInstance, c: PagosAdminControlador): void {
  servidor.get("/barberias/:barberiaId/pagos", c.equipo);
  servidor.post("/barberias/:barberiaId/pagos/cerrar", c.cerrar);
  servidor.post("/barberias/:barberiaId/pagos/:liquidacionId/pagada", c.pagada);
}

/** "Mis pagos" del barbero (según el permiso "verGananciasPropias"). */
export function registrarRutaMisPagos(servidor: FastifyInstance, c: PagosAdminControlador): void {
  servidor.get("/mis-pagos", { onRequest: requerirRol(["BARBERO"]) }, c.misPagos);
  servidor.get("/mi-trabajo", { onRequest: requerirRol(["BARBERO"]) }, c.miTrabajo);
}
