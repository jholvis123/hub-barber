import type { FastifyReply, FastifyRequest } from "fastify";
import type { ResolverBarberia } from "../../../barberias/aplicacion/casos-uso/resolver-barberia.js";
import type { ConsultarDisponibilidad } from "../../aplicacion/casos-uso/consultar-disponibilidad.js";
import { esquemaParamsDisponibilidad, esquemaQueryDisponibilidad } from "../esquemas/disponibilidad.esquemas.js";

export class DisponibilidadControlador {
  constructor(
    private readonly resolverBarberia: ResolverBarberia,
    private readonly consultarDisponibilidad: ConsultarDisponibilidad,
  ) {}

  consultar = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const { slug } = esquemaParamsDisponibilidad.parse(peticion.params);
    const { barberoId, servicioId, fecha } = esquemaQueryDisponibilidad.parse(peticion.query);

    const barberiaId = await this.resolverBarberia.ejecutar(slug);
    const resultado = await this.consultarDisponibilidad.ejecutar({ barberiaId, barberoId, servicioId, fecha });
    return respuesta.send(resultado);
  };
}
