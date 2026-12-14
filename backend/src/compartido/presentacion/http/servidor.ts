import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from "fastify";
import { manejadorErrores } from "./errores/manejador-errores.js";

export interface OpcionesServidor {
  logger: FastifyBaseLogger;
  origenesPermitidos: string[];
  /** Hay un proxy delante: tomar la IP de X-Forwarded-For. */
  confiarProxy?: boolean;
  /** Comprueba que la base de datos responde; lo usa /salud. */
  verificarBaseDatos: () => Promise<boolean>;
}

/** Crea el servidor HTTP con lo común a todos los módulos. Las rutas de cada módulo se registran desde arranque/. */
export async function crearServidor(opciones: OpcionesServidor): Promise<FastifyInstance> {
  const servidor = Fastify({ loggerInstance: opciones.logger, trustProxy: opciones.confiarProxy ?? false });

  await servidor.register(helmet);
  // credentials: el panel usa cookie de sesión.
  await servidor.register(cors, { origin: opciones.origenesPermitidos, credentials: true });
  servidor.setErrorHandler(manejadorErrores);
  servidor.setNotFoundHandler((peticion, respuesta) =>
    respuesta.status(404).send({
      error: { codigo: "RUTA_NO_ENCONTRADA", mensaje: `No existe ${peticion.method} ${peticion.url}` },
    }),
  );

  servidor.get("/salud", async (_peticion, respuesta) => {
    const baseDatosOk = await opciones.verificarBaseDatos().catch(() => false);
    return respuesta.status(baseDatosOk ? 200 : 503).send({
      estado: baseDatosOk ? "ok" : "degradado",
      baseDatos: baseDatosOk ? "ok" : "sin conexión",
    });
  });

  return servidor;
}
