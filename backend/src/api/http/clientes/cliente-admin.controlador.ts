import type { FastifyReply, FastifyRequest } from "fastify";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import type { AdministrarClientes } from "../../../application/clientes/casos/administrar-clientes.js";
import { esquemaFiltroClientes, esquemaParamsCliente } from "./cliente-admin.esquemas.js";

export class ClienteAdminControlador {
  constructor(private readonly casos: AdministrarClientes) {}

  listar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.listar(barberiaId, esquemaFiltroClientes.parse(p.query)));
  };

  obtener = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, clienteId } = esquemaParamsCliente.parse(p.params);
    return r.send(await this.casos.obtener(barberiaId, clienteId));
  };
}
