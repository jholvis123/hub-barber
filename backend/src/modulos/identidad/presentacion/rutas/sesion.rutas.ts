import type { FastifyInstance } from "fastify";
import type { SesionControlador } from "../controladores/sesion.controlador.js";

/** Única ruta del panel sin sesión: entrar. */
export function registrarRutaInicioSesion(servidor: FastifyInstance, controlador: SesionControlador): void {
  servidor.post("/sesion", controlador.iniciar);
}

export function registrarRutasSesion(servidor: FastifyInstance, controlador: SesionControlador): void {
  servidor.get("/sesion", controlador.yo);
  servidor.delete("/sesion", controlador.cerrar);
  servidor.post("/sesion/contrasena", controlador.cambiarContrasena);
}
