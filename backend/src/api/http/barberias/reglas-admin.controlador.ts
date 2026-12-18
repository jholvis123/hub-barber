import type { FastifyReply, FastifyRequest } from "fastify";
import type { AdministrarReglas } from "../../../application/barberias/casos/administrar-reglas.js";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { actorDe } from "../sesiones/requerir-administrador.js";
import { esquemaReglas } from "./reglas-admin.esquemas.js";

export class ReglasAdminControlador {
  constructor(private readonly casos: AdministrarReglas) {}

  obtener = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.header("Cache-Control", "no-store").send(await this.casos.obtener(barberiaId));
  };

  guardar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.guardar(actorDe(p), barberiaId, esquemaReglas.parse(p.body)));
  };
}
