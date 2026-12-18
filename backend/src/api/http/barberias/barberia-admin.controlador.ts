import type { FastifyReply, FastifyRequest } from "fastify";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { actorDe, esDueno } from "../sesiones/requerir-administrador.js";
import type { AdministrarBarberias } from "../../../application/barberias/casos/administrar-barberias.js";
import { esquemaCambiosBarberia, esquemaCambiosBarberiaDueno, esquemaNuevaBarberia } from "./barberia-admin.esquemas.js";

export class BarberiaAdminControlador {
  constructor(private readonly casos: AdministrarBarberias) {}

  listar = async (_p: FastifyRequest, r: FastifyReply) => r.send(await this.casos.listar());

  obtener = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.obtener(barberiaId));
  };

  crear = async (p: FastifyRequest, r: FastifyReply) => {
    return r.status(201).send(await this.casos.crear(actorDe(p), esquemaNuevaBarberia.parse(p.body)));
  };

  actualizar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const cambios = (esDueno(p) ? esquemaCambiosBarberiaDueno : esquemaCambiosBarberia).parse(p.body);
    return r.send(await this.casos.actualizar(actorDe(p), barberiaId, cambios));
  };
}
