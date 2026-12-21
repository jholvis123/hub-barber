import type { FastifyReply, FastifyRequest } from "fastify";
import type { TarjetaSellos } from "../../../application/fidelidad/casos/tarjeta-sellos.js";
import { esquemaParamsCobro } from "../caja/caja-admin.esquemas.js";
import { esquemaParamsCliente } from "../clientes/cliente-admin.esquemas.js";
import { actorDe } from "../sesiones/requerir-administrador.js";

export class SellosAdminControlador {
  constructor(private readonly caso: TarjetaSellos) {}

  /** Tarjeta del cliente de una cita: al cobrar se ofrece "usar premio" si está lista. */
  deReserva = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, reservaId } = esquemaParamsCobro.parse(p.params);
    return r.send({ tarjeta: await this.caso.deReserva(barberiaId, reservaId) });
  };

  /** Sello por una visita sin reserva. */
  sumarManual = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, clienteId } = esquemaParamsCliente.parse(p.params);
    return r.send({ tarjeta: await this.caso.sumarManual(actorDe(p), barberiaId, clienteId) });
  };
}
