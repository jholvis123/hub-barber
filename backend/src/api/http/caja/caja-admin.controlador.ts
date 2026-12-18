import type { FastifyReply, FastifyRequest } from "fastify";
import type { AdministrarCaja } from "../../../application/caja/casos/administrar-caja.js";
import type { CerrarCita } from "../../../application/caja/casos/cerrar-cita.js";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { actorDe } from "../sesiones/requerir-administrador.js";
import { esquemaAbrirCaja, esquemaCerrarCaja, esquemaCerrarCita, esquemaParamsCobro, esquemaSalida } from "./caja-admin.esquemas.js";

export class CajaAdminControlador {
  constructor(private readonly casos: { caja: AdministrarCaja; cerrarCita: CerrarCita }) {}

  ver = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.header("Cache-Control", "no-store").send(await this.casos.caja.ver(barberiaId));
  };

  abrir = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const { inicialCentavos } = esquemaAbrirCaja.parse(p.body);
    return r.send(await this.casos.caja.abrir(actorDe(p), barberiaId, inicialCentavos));
  };

  salida = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.caja.salida(actorDe(p), barberiaId, esquemaSalida.parse(p.body)));
  };

  cerrar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const { contadoCentavos } = esquemaCerrarCaja.parse(p.body);
    return r.send(await this.casos.caja.cerrar(actorDe(p), barberiaId, contadoCentavos));
  };

  reabrir = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.caja.reabrir(actorDe(p), barberiaId));
  };

  cerrarCita = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, reservaId } = esquemaParamsCobro.parse(p.params);
    return r.send(await this.casos.cerrarCita.ejecutar(actorDe(p), barberiaId, reservaId, esquemaCerrarCita.parse(p.body)));
  };
}
