import { resolve } from "node:path";
import fastifyStatic from "@fastify/static";
import type { FastifyInstance } from "fastify";

/**
 * Publica la carpeta del almacén en `prefijo` (ej. /archivos/...).
 * Cada archivo nuevo lleva un sufijo distinto en su nombre, así que se puede cachear "para siempre".
 */
export async function registrarArchivosPublicos(servidor: FastifyInstance, carpeta: string, prefijo: string): Promise<void> {
  await servidor.register(fastifyStatic, {
    root: resolve(carpeta),
    prefix: `${prefijo.replace(/\/+$/, "")}/`,
    decorateReply: false,
    index: false,
    list: false,
    dotfiles: "deny",
    immutable: true,
    maxAge: "365d",
    setHeaders: (respuesta) => {
      // helmet pone "same-origin": la web puede estar en otro dominio que la API.
      respuesta.header("Cross-Origin-Resource-Policy", "cross-origin");
    },
  });
}
