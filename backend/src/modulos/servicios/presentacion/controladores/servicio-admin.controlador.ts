import type { FastifyReply, FastifyRequest } from "fastify";
import { esquemaOrden, esquemaParamsBarberiaAdmin } from "../../../../compartido/presentacion/http/esquemas/admin.esquemas.js";
import { actorDe } from "../../../identidad/presentacion/middlewares/requerir-administrador.js";
import type { AdministrarServicios } from "../../aplicacion/casos-uso/admin/administrar-servicios.js";
import { esquemaCambiosServicio, esquemaNuevoServicio, esquemaParamsServicioAdmin } from "../esquemas/servicio-admin.esquemas.js";

export class ServicioAdminControlador {
  constructor(private readonly casos: AdministrarServicios) {}

  listar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.listar(barberiaId));
  };

  crear = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.status(201).send(await this.casos.crear(actorDe(p), barberiaId, esquemaNuevoServicio.parse(p.body)));
  };

  actualizar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, servicioId } = esquemaParamsServicioAdmin.parse(p.params);
    return r.send(await this.casos.actualizar(actorDe(p), barberiaId, servicioId, esquemaCambiosServicio.parse(p.body)));
  };

  ordenar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.ordenar(actorDe(p), barberiaId, esquemaOrden.parse(p.body).ids));
  };
}
