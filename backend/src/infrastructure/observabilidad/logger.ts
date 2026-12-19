import { pino, stdSerializers, type Logger } from "pino";
import type { Entorno } from "../configuracion/entorno.js";

export type { Logger };

export function crearLogger(entorno: Pick<Entorno, "NODE_ENV" | "NIVEL_LOG">): Logger {
  return pino({
    level: entorno.NIVEL_LOG,
    serializers: {
      // El GET de validación de Meta lleva el token de verificación en la query.
      req: (peticion) => {
        const { id, method, url, remoteAddress, remotePort } = stdSerializers.req(peticion);
        return { id, method, url: url?.split("?")[0], remoteAddress, remotePort };
      },
    },
    ...(entorno.NODE_ENV === "development" && {
      transport: { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } },
    }),
  });
}
