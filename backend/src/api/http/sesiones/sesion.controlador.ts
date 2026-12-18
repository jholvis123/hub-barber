import type {} from "@fastify/cookie";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { CambiarContrasena } from "../../../application/sesiones/casos/cambiar-contrasena.js";
import type { CerrarSesion } from "../../../application/sesiones/casos/cerrar-sesion.js";
import type { IniciarSesion } from "../../../application/sesiones/casos/iniciar-sesion.js";
import { esquemaCambioContrasena, esquemaCierreSesion, esquemaInicioSesion } from "./sesion.esquemas.js";
import { actorDe, COOKIE_SESION, sesionDe } from "./requerir-administrador.js";

export interface OpcionesCookie {
  /** true en producción (solo HTTPS). */
  segura: boolean;
}

export class SesionControlador {
  constructor(
    private readonly casos: { iniciar: IniciarSesion; cerrar: CerrarSesion; cambiarContrasena: CambiarContrasena },
    private readonly cookie: OpcionesCookie,
  ) {}

  iniciar = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const { correo, contrasena } = esquemaInicioSesion.parse(peticion.body);
    const sesion = await this.casos.iniciar.ejecutar({
      correo,
      contrasena,
      ip: peticion.ip ?? null,
      agente: peticion.headers["user-agent"] ?? null,
    });
    respuesta.setCookie(COOKIE_SESION, sesion.token, {
      httpOnly: true,
      secure: this.cookie.segura,
      sameSite: "strict",
      path: "/api/admin",
      expires: sesion.caducaEn,
    });
    return respuesta.send({ administrador: sesion.administrador });
  };

  yo = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    return respuesta.send({ administrador: sesionDe(peticion).administrador });
  };

  cerrar = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const { todas } = esquemaCierreSesion.parse(peticion.query);
    await this.casos.cerrar.ejecutar(actorDe(peticion), sesionDe(peticion).sesionId, Boolean(todas));
    respuesta.clearCookie(COOKIE_SESION, { path: "/api/admin" });
    return respuesta.status(204).send();
  };

  cambiarContrasena = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const { actual, nueva } = esquemaCambioContrasena.parse(peticion.body);
    const r = await this.casos.cambiarContrasena.ejecutar(actorDe(peticion), sesionDe(peticion).sesionId, actual, nueva);
    return respuesta.send(r);
  };
}
