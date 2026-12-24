import type { FastifyInstance } from "fastify";
import type { SesionControlador } from "./sesion.controlador.js";
import type { DuenoAdminControlador } from "./dueno-admin.controlador.js";
import type { UsuarioAdminControlador } from "./usuario-admin.controlador.js";

/** Única ruta del panel sin sesión: entrar. */
export function registrarRutaInicioSesion(servidor: FastifyInstance, controlador: SesionControlador): void {
  servidor.post("/sesion", controlador.iniciar);
}

export function registrarRutasSesion(servidor: FastifyInstance, controlador: SesionControlador): void {
  servidor.get("/sesion", controlador.yo);
  servidor.delete("/sesion", controlador.cerrar);
  servidor.post("/sesion/contrasena", controlador.cambiarContrasena);
}

/** Cuentas de dueño; solo SUPERADMIN. */
export function registrarRutasDuenoAdmin(servidor: FastifyInstance, c: DuenoAdminControlador): void {
  servidor.get("/barberias/:barberiaId/duenos", c.listar);
  servidor.post("/barberias/:barberiaId/duenos", c.crear);
  servidor.patch("/barberias/:barberiaId/duenos/:duenoId", c.actualizar);
  servidor.delete("/barberias/:barberiaId/duenos/:duenoId", c.eliminar);
}

/** Cuentas del equipo de todas las barberías; solo SUPERADMIN. */
export function registrarRutasUsuarioAdmin(servidor: FastifyInstance, c: UsuarioAdminControlador): void {
  servidor.get("/usuarios", c.listar);
  servidor.post("/usuarios", c.crear);
  servidor.patch("/usuarios/:usuarioId", c.actualizar);
  servidor.delete("/usuarios/:usuarioId", c.eliminar);
}
