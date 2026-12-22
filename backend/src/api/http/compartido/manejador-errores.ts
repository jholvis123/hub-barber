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

const TIPOS_DIAGNOSTICO = new Set([
  "Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError", "AggregateError", "FastifyError",
  "PrismaClientKnownRequestError", "PrismaClientUnknownRequestError", "PrismaClientValidationError",
  "PrismaClientInitializationError", "PrismaClientRustPanicError",
]);
const MENSAJES_DIAGNOSTICO: Record<string, string> = {
  P2021: "Falta una tabla del esquema esperado de PostgreSQL.",
  P2022: "Falta una columna del esquema esperado de PostgreSQL.",
  P1001: "No se pudo conectar a PostgreSQL.",
  P2024: "Se agotó la espera por una conexión a PostgreSQL.",
};

export function registrarErrorInterno(error: unknown, peticion: FastifyRequest) {
  const excepcion = error instanceof Error ? error : undefined;
  const tipo = excepcion && TIPOS_DIAGNOSTICO.has(excepcion.name) ? excepcion.name : "Error";
  const codigo = excepcion && "code" in excepcion && typeof excepcion.code === "string" && /^(?:P\d{4}|FST_ERR_[A-Z0-9_]{1,64})$/.test(excepcion.code)
    ? excepcion.code : "ERROR_INTERNO";
  const mensaje = MENSAJES_DIAGNOSTICO[codigo] ?? "Falló una operación interna al atender la solicitud.";
  // V8 incluye el mensaje literal en la primera línea y Prisma puede incluirlo en varias líneas.
  // Conservar únicamente ubicaciones de código relativas, nunca el encabezado original ni rutas locales.
  const encabezado = excepcion?.message ? `${excepcion.name}: ${excepcion.message}` : excepcion?.name ?? "";
  const pila = excepcion?.stack?.startsWith(encabezado) ? excepcion.stack.slice(encabezado.length) : "";
  const marcos = [...pila.matchAll(/^\s*at (?:[^\r\n]*?[\\/])?((?:src|dist)[\\/](?:api|application|domain|infrastructure)[\\/][\w./\\-]+\.[cm]?[jt]s:\d+:\d+)\)?\r?$/gm)]
    .slice(0, 12).map(([, marco]) => `    at ${marco!.replaceAll("\\", "/")}`);
  peticion.log.error({
    requestId: peticion.id, ruta: peticion.routeOptions.url,
    excepcion: { tipo, codigo, mensaje, stack: [`${tipo}: ${mensaje}`, ...marcos].join("\n") },
  }, "Error no controlado");
}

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
    registrarErrorInterno(error, peticion);
    return respuesta.status(500).send({ error: { codigo: "ERROR_INTERNO", mensaje: "Error interno del servidor" } });
  }
  return respuesta.status(estado).send({ error: { codigo: "PETICION_INVALIDA", mensaje: error.message } });
}
