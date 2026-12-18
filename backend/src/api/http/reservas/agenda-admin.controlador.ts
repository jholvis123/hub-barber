import type { FastifyReply, FastifyRequest } from "fastify";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { actorDe } from "../sesiones/requerir-administrador.js";
import type { AdministrarAgenda } from "../../../application/reservas/casos/administrar-agenda.js";
import { esquemaAccionCita, esquemaFiltroAgenda, esquemaParamsCita } from "./agenda-admin.esquemas.js";

export class AgendaAdminControlador {
  constructor(private readonly casos: AdministrarAgenda) {}

  listar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.listar(barberiaId, esquemaFiltroAgenda.parse(p.query)));
  };

  cambiarEstado = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, reservaId } = esquemaParamsCita.parse(p.params);
    const { accion } = esquemaAccionCita.parse(p.body);
    return r.send(await this.casos.cambiarEstado(actorDe(p), barberiaId, reservaId, accion));
  };
}
