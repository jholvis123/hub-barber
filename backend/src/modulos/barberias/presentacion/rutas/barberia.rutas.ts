import type { FastifyInstance } from "fastify";
import type { BarberiaControlador } from "../controladores/barberia.controlador.js";

export function registrarRutasBarberia(servidor: FastifyInstance, controlador: BarberiaControlador): void {
  servidor.get("/barberias/:slug", controlador.obtenerPublica);
}
