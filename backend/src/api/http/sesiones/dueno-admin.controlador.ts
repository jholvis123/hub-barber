import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import type { AdministrarDuenos } from "../../../application/sesiones/casos/administrar-duenos.js";
import { actorDe } from "./requerir-administrador.js";
import { esquemaCambioDueno, esquemaNuevoDueno } from "./sesion.esquemas.js";

const esquemaParamsDueno = esquemaParamsBarberiaAdmin.extend({ duenoId: z.uuid("duenoId inválido") });

export class DuenoAdminControlador {
  constructor(private readonly casos: AdministrarDuenos) {}

  listar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.listar(barberiaId));
  };

  crear = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.status(201).send(await this.casos.crear(actorDe(p), barberiaId, esquemaNuevoDueno.parse(p.body)));
  };

  actualizar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, duenoId } = esquemaParamsDueno.parse(p.params);
    await this.casos.cambiarActivo(actorDe(p), barberiaId, duenoId, esquemaCambioDueno.parse(p.body).activo);
    return r.status(204).send();
  };

  eliminar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, duenoId } = esquemaParamsDueno.parse(p.params);
    await this.casos.eliminar(actorDe(p), barberiaId, duenoId);
    return r.status(204).send();
  };
}
