import type { FastifyReply, FastifyRequest } from "fastify";
import type { AdministrarCobro } from "../../../application/adelantos/casos/administrar-cobro.js";
import { ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { actorDe } from "../sesiones/requerir-administrador.js";
import { esquemaAjustesAdelanto, esquemaFiltroPagos, esquemaParamsPago, esquemaRevision } from "./adelanto-admin.esquemas.js";

/** Adelanto con QR: configuración (dueño) y verificación de comprobantes (dueño y cajero). */
export class AdelantoAdminControlador {
  constructor(private readonly casos: AdministrarCobro) {}

  obtener = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.header("Cache-Control", "no-store").send(await this.casos.obtener(barberiaId));
  };

  guardar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.guardarAjustes(actorDe(p), barberiaId, esquemaAjustesAdelanto.parse(p.body)));
  };

  /** multipart/form-data con la imagen del QR en el campo "foto". */
  subirQr = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    if (!p.isMultipart()) throw new ErrorValidacion("Envía el QR como multipart/form-data en el campo \"foto\"");
    const archivo = await p.file();
    if (!archivo || archivo.fieldname !== "foto") throw new ErrorValidacion("Falta el QR (campo \"foto\")");
    if (!archivo.mimetype.startsWith("image/")) throw new ErrorValidacion("El QR debe ser una imagen");
    return r.send(await this.casos.subirQr(actorDe(p), barberiaId, new Uint8Array(await archivo.toBuffer())));
  };

  quitarQr = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await this.casos.quitarQr(actorDe(p), barberiaId));
  };

  listarPagos = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const { filtro } = esquemaFiltroPagos.parse(p.query);
    return r.header("Cache-Control", "no-store").send(await this.casos.listarPagos(barberiaId, filtro));
  };

  revisar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId, pagoId } = esquemaParamsPago.parse(p.params);
    const { aprobado } = esquemaRevision.parse(p.body);
    return r.send(await this.casos.revisar(actorDe(p), barberiaId, pagoId, aprobado));
  };
}
