import type { FastifyInstance } from "fastify";
import type { BarberiaAdminControlador } from "./barberia-admin.controlador.js";

/** Listar y crear: solo SUPERADMIN. */
export function registrarRutasBarberiaAdmin(servidor: FastifyInstance, c: BarberiaAdminControlador): void {
  servidor.get("/barberias", c.listar);
  servidor.post("/barberias", c.crear);
}

/** Ver y editar una barbería: SUPERADMIN o su dueño. */
export function registrarRutasBarberiaPropia(servidor: FastifyInstance, c: BarberiaAdminControlador): void {
  servidor.get("/barberias/:barberiaId", c.obtener);
  servidor.patch("/barberias/:barberiaId", c.actualizar);
  servidor.put("/barberias/:barberiaId/foto-entrada", c.subirFotoEntrada);
  servidor.delete("/barberias/:barberiaId/foto-entrada", c.quitarFotoEntrada);
}
