import type {} from "@fastify/multipart";
import type { FastifyReply, FastifyRequest } from "fastify";
import { esquemaOrden, esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { actorDe } from "../sesiones/requerir-administrador.js";
import type { AdministrarServicios } from "../../../application/servicios/casos/administrar-servicios.js";
import type { MediaServicio } from "../../../application/servicios/casos/media-servicio.js";
import { esquemaCambiosServicio, esquemaConsultaMedia, esquemaNuevoServicio, esquemaParamsServicioAdmin } from "./servicio-admin.esquemas.js";

export class ServicioAdminControlador {
  constructor(
    private readonly casos: AdministrarServicios,
    private readonly media: MediaServicio,
  ) {}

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

  eliminar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, servicioId } = esquemaParamsServicioAdmin.parse(p.params);
    return r.send(await this.casos.eliminar(actorDe(p), barberiaId, servicioId));
  };

  ordenar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.ordenar(actorDe(p), barberiaId, esquemaOrden.parse(p.body).ids));
  };

  subirMedia = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, servicioId } = esquemaParamsServicioAdmin.parse(p.params);
    const { inicio } = esquemaConsultaMedia.parse(p.query);
    if (!p.isMultipart()) throw new ErrorValidacion('Envía el archivo como multipart/form-data en el campo "archivo"');
    const archivo = await p.file();
    if (!archivo || archivo.fieldname !== "archivo") throw new ErrorValidacion('Falta el archivo (campo "archivo")');
    const tipo = archivo.mimetype.startsWith("image/") ? "foto" : archivo.mimetype.startsWith("video/") ? "video" : null;
    if (!tipo) throw new ErrorValidacion("El archivo debe ser una foto o un video");
    const datos = new Uint8Array(await archivo.toBuffer());

    await this.media.subir(actorDe(p), { barberiaId, servicioId, tipo, datos, inicioSeg: inicio });
    return r.send(await this.casos.obtener(barberiaId, servicioId));
  };

  quitarMedia = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, servicioId } = esquemaParamsServicioAdmin.parse(p.params);
    await this.media.quitar(actorDe(p), barberiaId, servicioId);
    return r.send(await this.casos.obtener(barberiaId, servicioId));
  };
}
