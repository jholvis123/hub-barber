import type { FastifyInstance } from "fastify";
import type { ReglasAdminControlador } from "./reglas-admin.controlador.js";

/** Leer: el superadmin y el equipo de la barbería (los paneles se adaptan a los permisos). */
export function registrarRutaLeerReglas(servidor: FastifyInstance, c: ReglasAdminControlador): void {
  servidor.get("/barberias/:barberiaId/reglas", c.obtener);
}

/** Cambiar: solo SUPERADMIN. */
export function registrarRutaGuardarReglas(servidor: FastifyInstance, c: ReglasAdminControlador): void {
  servidor.put("/barberias/:barberiaId/reglas", c.guardar);
}
