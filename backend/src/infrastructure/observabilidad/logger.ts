import { pino, stdSerializers, type Logger } from "pino";
import type { Entorno } from "../configuracion/entorno.js";

export type { Logger };

export function crearLogger(entorno: Pick<Entorno, "NODE_ENV" | "NIVEL_LOG">): Logger {
  return pino({
    level: entorno.NIVEL_LOG,
    serializers: {
      // No conservar URLs (pueden incluir tokens o identificadores) ni direcciones IP.
      req: (peticion) => {
        const { id, method } = stdSerializers.req(peticion);
        return { id, method };
      },
    },
    ...(entorno.NODE_ENV === "development" && {
      transport: { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } },
    }),
  });
}
