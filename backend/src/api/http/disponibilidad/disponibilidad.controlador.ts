import type { FastifyReply, FastifyRequest } from "fastify";
import type { ResolverBarberia } from "../../../application/barberias/casos/resolver-barberia.js";
import type { ConsultarDisponibilidad } from "../../../application/disponibilidad/casos/consultar-disponibilidad.js";
import { esquemaParamsDisponibilidad, esquemaQueryDisponibilidad } from "./disponibilidad.esquemas.js";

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
