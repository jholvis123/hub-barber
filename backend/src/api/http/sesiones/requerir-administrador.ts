// Tipos de cookies en la petición y la respuesta (el plugin se registra en arranque/).
import type {} from "@fastify/cookie";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Actor } from "../../../application/compartido/seguridad/actor.js";
import { ErrorNoAutenticado, ErrorNoAutorizado } from "../../../domain/compartido/error-dominio.js";
import type { ValidarSesion } from "../../../application/sesiones/casos/validar-sesion.js";
import type { SesionValida } from "../../../application/sesiones/dto/administrador.dto.js";
import type { Rol } from "../../../domain/sesiones/rol.js";

declare module "fastify" {
  interface FastifyRequest {
    /** Sesión del panel; la pone `requerirAdministrador`. */
    sesionAdmin?: SesionValida;
  }
}

export const COOKIE_SESION = "sesion_admin";
/** Cabecera que el panel manda siempre. */
export const CABECERA_PANEL = "x-panel";

/** Rechaza la petición si no trae una sesión válida del panel. */
export function requerirSesion(validar: ValidarSesion) {
  return async (peticion: FastifyRequest, _respuesta: FastifyReply) => {
    peticion.sesionAdmin = await validar.ejecutar(peticion.cookies[COOKIE_SESION]);
  };
}

/** Va después de requerirSesion: rechaza si el rol no alcanza. */
export function requerirRol(roles: readonly Rol[]) {
  return async (peticion: FastifyRequest, _respuesta: FastifyReply) => {
    if (!roles.includes(sesionDe(peticion).administrador.rol)) throw new ErrorNoAutorizado("No tienes permiso para esta sección");
  };
}

/** Rutas de una barbería: el superadmin entra a todas; los roles dados, solo a la suya. */
export function requerirEquipoBarberia(roles: readonly Rol[]) {
  return async (peticion: FastifyRequest) => {
    const { rol, barberiaId } = sesionDe(peticion).administrador;
    if (rol === "SUPERADMIN") return;
    const pedida = (peticion.params as { barberiaId?: string } | undefined)?.barberiaId;
    if (!roles.includes(rol) || !barberiaId || pedida !== barberiaId) {
      throw new ErrorNoAutorizado("No tienes permiso para administrar esta barbería");
    }
  };
}

/** Un dueño solo entra a las rutas de su propia barbería. */
export const requerirBarberiaPropia = requerirEquipoBarberia(["DUENO"]);

export const esDueno = (peticion: FastifyRequest) => sesionDe(peticion).administrador.rol === "DUENO";

/** Las peticiones que cambian datos deben traer la cabecera del panel. */
export async function exigirCabeceraPanel(peticion: FastifyRequest) {
  if (peticion.method === "GET" || peticion.method === "HEAD" || peticion.method === "OPTIONS") return;
  if (peticion.headers[CABECERA_PANEL] !== "1") throw new ErrorNoAutorizado("Petición rechazada: falta la cabecera del panel");
}

export function sesionDe(peticion: FastifyRequest): SesionValida {
  if (!peticion.sesionAdmin) throw new ErrorNoAutenticado("Inicia sesión para continuar");
  return peticion.sesionAdmin;
}

export function actorDe(peticion: FastifyRequest): Actor {
  const { id, rol } = sesionDe(peticion).administrador;
  return { administradorId: id, ip: peticion.ip ?? null, rol };
}
