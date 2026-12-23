import type {} from "@fastify/multipart";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import {
  esquemaOrden,
  esquemaParamsBarberiaAdmin,
  esquemaParamsBarberoAdmin,
} from "../compartido/admin.esquemas.js";
import { actorDe } from "../sesiones/requerir-administrador.js";
import type { ActualizarFotoBarbero } from "../../../application/barberos/casos/actualizar-foto-barbero.js";
import type { AdministrarBarberos } from "../../../application/barberos/casos/administrar-barberos.js";
import type { EliminarFotoBarbero } from "../../../application/barberos/casos/eliminar-foto-barbero.js";
import type { TrabajosBarbero } from "../../../application/barberos/casos/trabajos-barbero.js";
import { esquemaCambiosBarbero, esquemaNuevoBarbero, esquemaParamsFoto, esquemaParamsTrabajo, esquemaServiciosBarbero } from "./barbero-admin.esquemas.js";

export class BarberoAdminControlador {
  constructor(
    private readonly casos: { barberos: AdministrarBarberos; actualizarFoto: ActualizarFotoBarbero; eliminarFoto: EliminarFotoBarbero; trabajos: TrabajosBarbero },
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

  eliminar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    await this.casos.barberos.eliminar(actorDe(p), barberiaId, barberoId);
    return r.code(204).send();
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

  listarTrabajos = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    return r.send(await this.casos.trabajos.listar(barberiaId, barberoId));
  };

  /** multipart/form-data: campo opcional "titulo" (antes del archivo) y la imagen en "foto". */
  subirTrabajo = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    if (!p.isMultipart()) throw new ErrorValidacion("Envía la foto como multipart/form-data en el campo \"foto\"");
    const archivo = await p.file();
    if (!archivo || archivo.fieldname !== "foto") throw new ErrorValidacion("Falta la foto (campo \"foto\")");
    if (!archivo.mimetype.startsWith("image/")) throw new ErrorValidacion("El archivo debe ser una imagen");
    const campo = archivo.fields.titulo;
    const titulo = campo && !Array.isArray(campo) && campo.type === "field" ? String(campo.value) : null;
    const datos = new Uint8Array(await archivo.toBuffer());
    return r.status(201).send(await this.casos.trabajos.subir(actorDe(p), barberiaId, barberoId, datos, titulo));
  };

  quitarTrabajo = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId, trabajoId } = esquemaParamsTrabajo.parse(p.params);
    return r.send(await this.casos.trabajos.quitar(actorDe(p), barberiaId, barberoId, trabajoId));
  };

  ordenarTrabajos = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    return r.send(await this.casos.trabajos.ordenar(actorDe(p), barberiaId, barberoId, esquemaOrden.parse(p.body).ids));
  };
}
