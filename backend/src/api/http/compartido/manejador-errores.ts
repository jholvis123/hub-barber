import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { ErrorDemasiadosIntentos, ErrorDominio } from "../../../domain/compartido/error-dominio.js";

const ESTADO_POR_CODIGO: Record<string, number> = {
  NO_ENCONTRADO: 404,
  CONFLICTO: 409,
  REGLA_NEGOCIO: 422,
  VALIDACION: 400,
  NO_AUTORIZADO: 403,
  NO_AUTENTICADO: 401,
  DEMASIADOS_INTENTOS: 429,
};

/** Traduce cualquier error a una respuesta JSON uniforme: { error: { codigo, mensaje } }. */
export function manejadorErrores(error: FastifyError | Error, peticion: FastifyRequest, respuesta: FastifyReply) {
  if (error instanceof ErrorDemasiadosIntentos) respuesta.header("Retry-After", String(error.segundosEspera));
  if (error instanceof ErrorDominio) {
    return respuesta
      .status(ESTADO_POR_CODIGO[error.codigo] ?? 400)
      .send({ error: { codigo: error.codigo, mensaje: error.message } });
  }

  if (error instanceof ZodError) {
    return respuesta.status(400).send({
      error: { codigo: "VALIDACION", mensaje: "Datos inválidos", detalles: error.issues },
    });
  }

  const estado = "statusCode" in error && typeof error.statusCode === "number" ? error.statusCode : 500;
  if (estado >= 500) {
    peticion.log.error({ err: error }, "Error no controlado");
    return respuesta.status(500).send({ error: { codigo: "ERROR_INTERNO", mensaje: "Error interno del servidor" } });
  }
  return respuesta.status(estado).send({ error: { codigo: "PETICION_INVALIDA", mensaje: error.message } });
}
