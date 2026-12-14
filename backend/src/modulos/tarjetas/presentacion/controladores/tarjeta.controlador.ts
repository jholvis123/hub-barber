import type { FastifyReply, FastifyRequest } from "fastify";
import type { GenerarTarjetaReserva } from "../../aplicacion/casos-uso/generar-tarjeta-reserva.js";
import { esquemaVistaPrevia } from "../esquemas/tarjeta.esquemas.js";

/** Vista previa con datos de ejemplo: para diseñar plantillas nuevas sin crear reservas. */
export class TarjetaControlador {
  constructor(private readonly generar: GenerarTarjetaReserva) {}

  vistaPrevia = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const { tema, color } = esquemaVistaPrevia.parse(peticion.query);
    const png = await this.generar.ejecutar({
      temaId: tema,
      colorPrimario: color ?? null,
      nombreBarberia: "Barbería Demo",
      direccion: "Av. Arce 2345, La Paz",
      nombreCliente: "Andrés",
      servicio: "Corte y barba",
      barbero: "Joaquín",
      fechaTexto: "martes 15 de diciembre",
      horaTexto: "10:00",
      precioTexto: "Bs 65",
      codigo: "A1B2C3",
    });
    return respuesta.type("image/png").header("Cache-Control", "no-store").send(Buffer.from(png));
  };
}
