import type { FastifyReply, FastifyRequest } from "fastify";
import type { LiquidarPagos } from "../../../application/pagos/casos/liquidar-pagos.js";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { actorDe, sesionDe } from "../sesiones/requerir-administrador.js";
import { esquemaCerrarPeriodo, esquemaConsultaPagos, esquemaConsultaTrabajo, esquemaMarcarPagada, esquemaParamsLiquidacion } from "./pagos-admin.esquemas.js";

export class PagosAdminControlador {
  constructor(private readonly caso: LiquidarPagos) {}

  equipo = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const { desde } = esquemaConsultaPagos.parse(p.query);
    return r.header("Cache-Control", "no-store").send(await this.caso.equipo(actorDe(p), barberiaId, desde));
  };

  cerrar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.caso.cerrarPeriodo(actorDe(p), barberiaId, esquemaCerrarPeriodo.parse(p.body)));
  };

  pagada = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, liquidacionId } = esquemaParamsLiquidacion.parse(p.params);
    const { metodo } = esquemaMarcarPagada.parse(p.body);
    await this.caso.marcarPagada(actorDe(p), barberiaId, liquidacionId, metodo);
    return r.status(204).send();
  };

  misPagos = async (p: FastifyRequest, r: FastifyReply) => {
    return r.header("Cache-Control", "no-store").send(await this.caso.misPagos(sesionDe(p).administrador));
  };

  miTrabajo = async (p: FastifyRequest, r: FastifyReply) => {
    const { rango } = esquemaConsultaTrabajo.parse(p.query);
    return r.header("Cache-Control", "no-store").send(await this.caso.miTrabajo(sesionDe(p).administrador, rango));
  };
}
