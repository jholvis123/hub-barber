import type { FastifyInstance } from "fastify";
import type { DisponibilidadControlador } from "../controladores/disponibilidad.controlador.js";

export function registrarRutasDisponibilidad(servidor: FastifyInstance, controlador: DisponibilidadControlador): void {
  // GET /api/barberias/demo/disponibilidad?barberoId=...&servicioId=...&fecha=2026-12-15
  servidor.get("/barberias/:slug/disponibilidad", controlador.consultar);
}
