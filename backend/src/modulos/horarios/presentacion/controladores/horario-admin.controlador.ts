import type { FastifyReply, FastifyRequest } from "fastify";
import { esquemaParamsBarberoAdmin } from "../../../../compartido/presentacion/http/esquemas/admin.esquemas.js";
import { actorDe } from "../../../identidad/presentacion/middlewares/requerir-administrador.js";
import type { AdministrarHorarios } from "../../aplicacion/casos-uso/admin/administrar-horarios.js";
import { esquemaHorario, esquemaNuevoBloqueo, esquemaParamsBloqueo } from "../esquemas/horario-admin.esquemas.js";

export class HorarioAdminControlador {
  constructor(private readonly casos: AdministrarHorarios) {}

  horario = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    return r.send({ franjas: await this.casos.horario(barberiaId, barberoId) });
  };

  reemplazarHorario = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    const { franjas } = esquemaHorario.parse(p.body);
    return r.send({ franjas: await this.casos.reemplazarHorario(actorDe(p), barberiaId, barberoId, franjas) });
  };

  bloqueos = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    return r.send(await this.casos.bloqueos(barberiaId, barberoId));
  };

  crearBloqueo = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    return r.status(201).send(await this.casos.crearBloqueo(actorDe(p), barberiaId, barberoId, esquemaNuevoBloqueo.parse(p.body)));
  };

  eliminarBloqueo = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId, bloqueoId } = esquemaParamsBloqueo.parse(p.params);
    await this.casos.eliminarBloqueo(actorDe(p), barberiaId, barberoId, bloqueoId);
    return r.status(204).send();
  };
}
