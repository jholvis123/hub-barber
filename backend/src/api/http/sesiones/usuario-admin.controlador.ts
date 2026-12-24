import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AdministrarUsuarios } from "../../../application/sesiones/casos/administrar-usuarios.js";
import { ROLES_EQUIPO } from "../../../domain/sesiones/rol.js";
import { actorDe } from "./requerir-administrador.js";

const esquemaFiltro = z.strictObject({
  barberiaId: z.uuid("barberiaId inválido").optional(),
  rol: z.enum(ROLES_EQUIPO).optional(),
});

const esquemaNuevo = z.discriminatedUnion("rol", [
  z.strictObject({
    rol: z.enum(["DUENO", "CAJERO"]),
    barberiaId: z.uuid("barberiaId inválido"),
    nombre: z.string().trim().min(2).max(80),
    correo: z.string().trim().min(3).max(254),
    contrasena: z.string().min(1).max(200),
  }),
  z.strictObject({
    rol: z.literal("BARBERO"),
    barberiaId: z.uuid("barberiaId inválido"),
    barberoId: z.uuid("barberoId inválido"),
    correo: z.string().trim().min(3).max(254),
    contrasena: z.string().min(1).max(200),
  }),
]);

const esquemaParams = z.object({ usuarioId: z.uuid("usuarioId inválido") });
const esquemaCambio = z.strictObject({ activo: z.boolean() });

export class UsuarioAdminControlador {
  constructor(private readonly casos: AdministrarUsuarios) {}

  listar = async (p: FastifyRequest, r: FastifyReply) => {
    const usuarios = await this.casos.listar(esquemaFiltro.parse(p.query));
    return r.header("Cache-Control", "no-store").send(usuarios.map((u) => ({ ...u, ultimoIngresoEn: u.ultimoIngresoEn?.toISOString() ?? null })));
  };

  crear = async (p: FastifyRequest, r: FastifyReply) => {
    return r.status(201).send(await this.casos.crear(actorDe(p), esquemaNuevo.parse(p.body)));
  };

  actualizar = async (p: FastifyRequest, r: FastifyReply) => {
    const { usuarioId } = esquemaParams.parse(p.params);
    await this.casos.cambiarActivo(actorDe(p), usuarioId, esquemaCambio.parse(p.body).activo);
    return r.status(204).send();
  };

  eliminar = async (p: FastifyRequest, r: FastifyReply) => {
    const { usuarioId } = esquemaParams.parse(p.params);
    await this.casos.eliminar(actorDe(p), usuarioId);
    return r.status(204).send();
  };
}
