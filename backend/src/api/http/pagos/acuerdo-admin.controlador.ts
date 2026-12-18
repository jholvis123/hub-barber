import type { FastifyReply, FastifyRequest } from "fastify";
import type { AcuerdosBarbero, AdministrarAcuerdos } from "../../../application/pagos/casos/administrar-acuerdos.js";
import type { AcuerdoGuardado } from "../../../application/pagos/puertos/repositorio-acuerdos.js";
import { esquemaParamsBarberoAdmin } from "../compartido/admin.esquemas.js";
import { actorDe } from "../sesiones/requerir-administrador.js";
import { esquemaAcuerdo } from "./acuerdo-admin.esquemas.js";

export class AcuerdoAdminControlador {
  constructor(private readonly casos: AdministrarAcuerdos) {}

  obtener = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    return r.header("Cache-Control", "no-store").send(aRespuesta(await this.casos.obtener(barberiaId, barberoId)));
  };

  guardar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    return r.send(aRespuesta(await this.casos.guardar(actorDe(p), barberiaId, barberoId, esquemaAcuerdo.parse(p.body))));
  };
}

function aRespuesta({ vigente, programado }: AcuerdosBarbero) {
  const json = (a: AcuerdoGuardado | null) => a && { ...a, desde: a.desde.toISOString() };
  return { vigente: json(vigente), programado: json(programado) };
}
