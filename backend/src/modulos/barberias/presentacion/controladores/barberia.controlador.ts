import type { FastifyReply, FastifyRequest } from "fastify";
import type { ObtenerBarberiaPublica } from "../../aplicacion/casos-uso/obtener-barberia-publica.js";
import { esquemaParamsBarberia } from "../esquemas/barberia.esquemas.js";

export class BarberiaControlador {
  constructor(private readonly obtenerBarberiaPublica: ObtenerBarberiaPublica) {}

  obtenerPublica = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const { slug } = esquemaParamsBarberia.parse(peticion.params);
    const barberia = await this.obtenerBarberiaPublica.ejecutar(slug);
    return respuesta.send(barberia);
  };
}
