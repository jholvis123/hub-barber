import type { FastifyInstance } from "fastify";
import type { TarjetaControlador } from "../controladores/tarjeta.controlador.js";

/** Solo en desarrollo: GET /api/tarjetas/vista-previa?tema=editorial&color=%23AA3355 */
export function registrarRutasTarjeta(servidor: FastifyInstance, controlador: TarjetaControlador): void {
  servidor.get("/tarjetas/vista-previa", controlador.vistaPrevia);
}
