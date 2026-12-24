import { z } from "zod";
import type {} from "@fastify/multipart";
import type { FastifyReply, FastifyRequest } from "fastify";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { actorDe, esDueno, sesionDe } from "../sesiones/requerir-administrador.js";
import type { AdministrarBarberias } from "../../../application/barberias/casos/administrar-barberias.js";
import { ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import type { FotoEntrada } from "../../../application/barberias/casos/foto-entrada.js";
import { esquemaCambiosBarberia, esquemaCambiosBarberiaDueno, esquemaNuevaBarberia } from "./barberia-admin.esquemas.js";

export class BarberiaAdminControlador {
  constructor(
    private readonly casos: AdministrarBarberias,
    private readonly fotoEntrada: FotoEntrada,
  ) {}

  listar = async (_p: FastifyRequest, r: FastifyReply) => r.send(await this.casos.listar());

  obtener = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(this.visible(p, await this.casos.obtener(barberiaId)));
  };

  /** Solo nombre, marca y estado: el barbero no ve los datos administrativos. */
  miBarberia = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = sesionDe(p).administrador;
    if (!barberiaId) return r.send({ barberia: null });
    const b = await this.casos.obtener(barberiaId);
    return r.header("Cache-Control", "no-store").send({
      barberia: { id: b.id, nombre: b.nombre, temaId: b.temaId, colorPrimario: b.marca.colorPrimario ?? null, activa: b.activa, urlReserva: b.urlReserva },
    });
  };

  eliminar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const { confirmacion } = z.object({ confirmacion: z.string().max(200) }).parse(p.body ?? {});
    return r.send(await this.casos.eliminar(actorDe(p), barberiaId, confirmacion));
  };

  crear = async (p: FastifyRequest, r: FastifyReply) => {
    return r.status(201).send(await this.casos.crear(actorDe(p), esquemaNuevaBarberia.parse(p.body)));
  };

  actualizar = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const cambios = (esDueno(p) ? esquemaCambiosBarberiaDueno : esquemaCambiosBarberia).parse(p.body);
    return r.send(this.visible(p, await this.casos.actualizar(actorDe(p), barberiaId, cambios)));
  };

  /** multipart/form-data con la imagen en el campo "foto". */
  subirFotoEntrada = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    if (!p.isMultipart()) throw new ErrorValidacion("Envía la foto como multipart/form-data en el campo \"foto\"");
    const archivo = await p.file();
    if (!archivo || archivo.fieldname !== "foto") throw new ErrorValidacion("Falta la foto (campo \"foto\")");
    if (!archivo.mimetype.startsWith("image/")) throw new ErrorValidacion("El archivo debe ser una imagen");
    await this.fotoEntrada.subir(actorDe(p), barberiaId, new Uint8Array(await archivo.toBuffer()));
    return r.send(this.visible(p, await this.casos.obtener(barberiaId)));
  };

  quitarFotoEntrada = async (p: FastifyRequest, r: FastifyReply) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    await this.fotoEntrada.quitar(actorDe(p), barberiaId);
    return r.send(this.visible(p, await this.casos.obtener(barberiaId)));
  };

  private visible(p: FastifyRequest, barberia: Awaited<ReturnType<AdministrarBarberias["obtener"]>>) {
    return actorDe(p).rol === "SUPERADMIN" ? barberia : { ...barberia, whatsappPhoneNumberId: null, whatsappDueno: null };
  }
}
