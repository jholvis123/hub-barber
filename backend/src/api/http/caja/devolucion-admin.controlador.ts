import type { FastifyReply, FastifyRequest } from "fastify";
import type { RegistrarDevolucion } from "../../../application/caja/casos/registrar-devolucion.js";
import { actorDe } from "../sesiones/requerir-administrador.js";
import { esquemaParamsCobro } from "./caja-admin.esquemas.js";
import { esquemaDevolucion } from "./devolucion-admin.esquemas.js";

export class DevolucionAdminControlador {
  constructor(private readonly caso: RegistrarDevolucion) {}

  registrar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, reservaId } = esquemaParamsCobro.parse(p.params);
    return r.send(await this.caso.ejecutar(actorDe(p), barberiaId, reservaId, esquemaDevolucion.parse(p.body)));
  };
}
