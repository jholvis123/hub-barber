import type { FastifyInstance } from "fastify";
import type { ReservaControlador } from "./reserva.controlador.js";

export function registrarRutasReserva(servidor: FastifyInstance, controlador: ReservaControlador): void {
  // POST para que el token viaje en el cuerpo y no quede en los logs de URLs.
  servidor.post("/barberias/:slug/invitacion", controlador.invitacion);
  servidor.post("/barberias/:slug/reservas", controlador.crear);
  servidor.get("/barberias/:slug/reservas/:id", controlador.obtener);
  servidor.post("/barberias/:slug/reservas/:id/confirmar", controlador.confirmar);
  servidor.post("/barberias/:slug/reservas/:id/cancelar", controlador.cancelar);
  servidor.post("/barberias/:slug/reservas/:id/llegada", controlador.llegada);
}
