import type {} from "@fastify/multipart";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ErrorValidacion } from "../../../../compartido/dominio/errores/error-dominio.js";
import {
  esquemaOrden,
  esquemaParamsBarberiaAdmin,
  esquemaParamsBarberoAdmin,
} from "../../../../compartido/presentacion/http/esquemas/admin.esquemas.js";
import { actorDe } from "../../../identidad/presentacion/middlewares/requerir-administrador.js";
import type { ActualizarFotoBarbero } from "../../aplicacion/casos-uso/actualizar-foto-barbero.js";
import type { AdministrarBarberos } from "../../aplicacion/casos-uso/admin/administrar-barberos.js";
import type { EliminarFotoBarbero } from "../../aplicacion/casos-uso/eliminar-foto-barbero.js";
import { esquemaCambiosBarbero, esquemaNuevoBarbero, esquemaParamsFoto, esquemaServiciosBarbero } from "../esquemas/barbero-admin.esquemas.js";

export class BarberoAdminControlador {
  constructor(
    private readonly casos: { barberos: AdministrarBarberos; actualizarFoto: ActualizarFotoBarbero; eliminarFoto: EliminarFotoBarbero },
  ) {}

  listar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.barberos.listar(barberiaId));
  };

  obtener = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    return r.send(await this.casos.barberos.obtener(barberiaId, barberoId));
  };

  crear = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.status(201).send(await this.casos.barberos.crear(actorDe(p), barberiaId, esquemaNuevoBarbero.parse(p.body)));
  };

  actualizar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    return r.send(await this.casos.barberos.actualizar(actorDe(p), barberiaId, barberoId, esquemaCambiosBarbero.parse(p.body)));
  };

  asignarServicios = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    const { servicioIds } = esquemaServiciosBarbero.parse(p.body);
    return r.send(await this.casos.barberos.asignarServicios(actorDe(p), barberiaId, barberoId, servicioIds));
  };

  ordenar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.barberos.ordenar(actorDe(p), barberiaId, esquemaOrden.parse(p.body).ids));
  };

  /** multipart/form-data con un archivo en el campo "foto". */
  subirFoto = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId, tipo } = esquemaParamsFoto.parse(p.params);
    if (!p.isMultipart()) throw new ErrorValidacion("Envía la foto como multipart/form-data en el campo \"foto\"");
    const archivo = await p.file();
    if (!archivo || archivo.fieldname !== "foto") throw new ErrorValidacion("Falta la foto (campo \"foto\")");
    if (!archivo.mimetype.startsWith("image/")) throw new ErrorValidacion("El archivo debe ser una imagen");
    const datos = new Uint8Array(await archivo.toBuffer());

    await this.casos.actualizarFoto.ejecutar({ barberiaId, barberoId, tipo, datos }, actorDe(p));
    return r.send(await this.casos.barberos.obtener(barberiaId, barberoId));
  };

  eliminarFoto = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId, tipo } = esquemaParamsFoto.parse(p.params);
    await this.casos.eliminarFoto.ejecutar(actorDe(p), barberiaId, barberoId, tipo);
    return r.send(await this.casos.barberos.obtener(barberiaId, barberoId));
  };
}
