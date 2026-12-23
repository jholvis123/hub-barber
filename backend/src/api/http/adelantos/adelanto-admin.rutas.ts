import type { FastifyInstance } from "fastify";
import type { AdelantoAdminControlador } from "./adelanto-admin.controlador.js";

/** Ver la configuración y revisar comprobantes: el dueño, el cajero y el superadmin. */
export function registrarRutasAdelantoEquipo(servidor: FastifyInstance, c: AdelantoAdminControlador): void {
  servidor.get("/barberias/:barberiaId/adelantos", c.obtener);
  servidor.get("/barberias/:barberiaId/adelantos/pagos", c.listarPagos);
  servidor.post("/barberias/:barberiaId/adelantos/pagos/:pagoId/revision", c.revisar);
}

/** Cambiar el QR, el porcentaje y el plazo: el dueño y el superadmin. */
export function registrarRutasAdelantoDueno(servidor: FastifyInstance, c: AdelantoAdminControlador): void {
  servidor.put("/barberias/:barberiaId/adelantos", c.guardar);
  servidor.put("/barberias/:barberiaId/adelantos/qr", c.subirQr);
  servidor.delete("/barberias/:barberiaId/adelantos/qr", c.quitarQr);
}
