import type { FastifyInstance } from "fastify";
import type { HorarioAdminControlador } from "../controladores/horario-admin.controlador.js";

export function registrarRutasHorarioAdmin(servidor: FastifyInstance, c: HorarioAdminControlador): void {
  const base = "/barberias/:barberiaId/barberos/:barberoId";
  servidor.get(`${base}/horario`, c.horario);
  servidor.put(`${base}/horario`, c.reemplazarHorario);
  servidor.get(`${base}/bloqueos`, c.bloqueos);
  servidor.post(`${base}/bloqueos`, c.crearBloqueo);
  servidor.delete(`${base}/bloqueos/:bloqueoId`, c.eliminarBloqueo);
}
