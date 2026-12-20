import type { FastifyInstance } from "fastify";
import type { SellosAdminControlador } from "./sellos-admin.controlador.js";

/** Quien cobra (dueño y cajero) consulta la tarjeta del cliente de la cita. */
export function registrarRutaTarjetaReserva(servidor: FastifyInstance, c: SellosAdminControlador): void {
  servidor.get("/barberias/:barberiaId/reservas/:reservaId/tarjeta", c.deReserva);
}

/** El dueño suma un sello a mano desde la ficha del cliente. */
export function registrarRutasSellosCliente(servidor: FastifyInstance, c: SellosAdminControlador): void {
  servidor.post("/barberias/:barberiaId/clientes/:clienteId/sellos", c.sumarManual);
}
