import { pino, type Logger } from "pino";
import type { Entorno } from "../configuracion/entorno.js";

export type { Logger };

export function crearLogger(entorno: Pick<Entorno, "NODE_ENV" | "NIVEL_LOG">): Logger {
  return pino({
    level: entorno.NIVEL_LOG,
    ...(entorno.NODE_ENV === "development" && {
      transport: { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } },
    }),
  });
}
