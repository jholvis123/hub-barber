import type { FastifyInstance } from "fastify";
import type { BarberiaAdminControlador } from "./barberia-admin.controlador.js";

/** Listar, crear y eliminar: solo SUPERADMIN. */
export function registrarRutasBarberiaAdmin(servidor: FastifyInstance, c: BarberiaAdminControlador): void {
  servidor.get("/barberias", c.listar);
  servidor.post("/barberias", c.crear);
  servidor.delete("/barberias/:barberiaId", c.eliminar);
}

/** Ver una barbería: SUPERADMIN o su equipo (dueño y cajero). */
export function registrarRutaVerBarberia(servidor: FastifyInstance, c: BarberiaAdminControlador): void {
  servidor.get("/barberias/:barberiaId", c.obtener);
}

/** Editar una barbería: SUPERADMIN o su dueño. */
export function registrarRutasBarberiaPropia(servidor: FastifyInstance, c: BarberiaAdminControlador): void {
  servidor.patch("/barberias/:barberiaId", c.actualizar);
  servidor.put("/barberias/:barberiaId/foto-entrada", c.subirFotoEntrada);
  servidor.delete("/barberias/:barberiaId/foto-entrada", c.quitarFotoEntrada);
}

/** La barbería de quien tiene sesión, con lo justo para pintar su panel (cualquier rol del equipo). */
export function registrarRutaMiBarberia(servidor: FastifyInstance, c: BarberiaAdminControlador): void {
  servidor.get("/mi-barberia", c.miBarberia);
}
