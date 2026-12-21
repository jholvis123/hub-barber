import { ESTADOS_PRIVACIDAD, METODOS_PRIVACIDAD, TIPOS_PRIVACIDAD } from "@bar/shared";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { PortalPrivacidad } from "../../../application/privacidad/casos/portal-privacidad.js";
import type { AdministrarPrivacidad } from "../../../application/privacidad/casos/administrar-privacidad.js";
import { ErrorDominio, ErrorNoAutorizado, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { manejadorErrores } from "../compartido/manejador-errores.js";
import { actorDe } from "../sesiones/requerir-administrador.js";

const texto = (maximo: number) => z.string().trim().min(1).max(maximo);
const codigo = z.string().trim().regex(/^[\w-]{43}$/);
const entrada = z.strictObject({
  tipo: z.enum(TIPOS_PRIVACIDAD),
  contacto: z.string().trim().pipe(z.union([z.email().max(180), z.string().regex(/^\+[1-9]\d{7,14}$/)])),
  descripcion: texto(1500).min(12),
  slug: z.union([z.literal(""), z.string().trim().regex(/^[a-z0-9-]{1,60}$/)]).optional(),
  sitio: z.string().max(200).optional(),
});
const seguimiento = z.strictObject({
  codigo, mensaje: z.union([z.literal(""), texto(1000)]).optional(),
});
const gestion = z.strictObject({
  version: z.number().int().nonnegative(),
  estado: z.enum(ESTADOS_PRIVACIDAD).optional(),
  respuesta: texto(1000).optional(),
  observacion: texto(1000).optional(),
  verificacion: z.strictObject({ metodo: z.enum(METODOS_PRIVACIDAD), nota: texto(240).min(10) }).optional(),
}).refine((g) => !!(g.estado || g.respuesta || g.observacion))
  .refine((g) => !g.verificacion || g.estado === "verificada");

function proteger(api: FastifyInstance) {
  api.addHook("onRequest", async (_p, r) => {
    r.header("Cache-Control", "no-store").header("Referrer-Policy", "no-referrer");
  });
  // Evita escribir datos introducidos al registrar errores de Prisma o de validación.
  api.setErrorHandler((error, p, r) => {
    if (error instanceof ErrorDominio) return manejadorErrores(error, p, r);
    if (error instanceof z.ZodError) return r.code(400).send({ error: { mensaje: "Revisa los campos y vuelve a intentar." } });
    if (error instanceof Error && "statusCode" in error && typeof error.statusCode === "number" && error.statusCode >= 400 && error.statusCode < 500) {
      return r.code(error.statusCode).send({ error: { mensaje: "La solicitud no pudo procesarse." } });
    }
    p.log.error("No se pudo procesar una operación de privacidad");
    return r.code(500).send({ error: { mensaje: "No se pudo procesar la solicitud." } });
  });
}

const paginaFormulario = "/solicitudes-privacidad";
const escapeHtml = (texto: string) => texto.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const formularioNativo = (p: FastifyRequest) => p.headers["content-type"]?.startsWith("application/x-www-form-urlencoded");

function respuestaPublica(p: FastifyRequest, r: FastifyReply, status: number, datos: object, contenido: string) {
  if (!formularioNativo(p)) return r.code(status).send(datos);
  return r.code(status).type("text/html; charset=utf-8").send(`<!doctype html><html lang="es"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>Solicitudes de privacidad · BarberHub</title>
    <main><h1>Solicitudes de privacidad</h1>${contenido}<p><a href="${paginaFormulario}">Volver al formulario</a></p></main></html>`);
}

export function registrarPrivacidadPublica(api: FastifyInstance, portal: PortalPrivacidad, urlFrontend: string) {
  proteger(api);
  const origen = new URL(urlFrontend).origin;
  api.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_p, cuerpo, listo) => {
    listo(null, Object.fromEntries(new URLSearchParams(String(cuerpo))));
  });
  api.addHook("onRequest", async (p) => {
    if (p.method === "POST" && p.headers.origin !== origen) throw new ErrorNoAutorizado("Origen de solicitud no autorizado.");
  });

  api.get("/privacidad/barberias", async (p) => {
    const { q } = z.object({ q: z.string().trim().min(2).max(60) }).parse(p.query);
    return portal.barberias(q, p.ip);
  });
  api.post("/privacidad/solicitudes", { bodyLimit: 8192 }, async (p, r) => {
    const { sitio, ...datos } = entrada.parse(p.body);
    const resultado = await portal.crear(datos, p.ip, sitio ?? "");
    return respuestaPublica(p, r, 201, resultado, `<p>Solicitud recibida. Guarda tu código en un lugar privado:</p><p><strong>${escapeHtml(resultado.codigo)}</strong></p>`);
  });
  api.post("/privacidad/seguimiento", { bodyLimit: 8192 }, async (p, r) => {
    const { codigo, mensaje } = seguimiento.parse(p.body);
    const resultado = await portal.seguimiento(codigo, p.ip, mensaje || undefined);
    return respuestaPublica(p, r, 200, resultado, `<p>Estado: ${escapeHtml(resultado.estado.replaceAll("_", " "))}</p>
      <h2>Respuestas</h2><ul>${resultado.mensajes.map((m) => `<li>${escapeHtml(m.texto)}</li>`).join("")}</ul>`);
  });
}

export function registrarPrivacidadAdmin(api: FastifyInstance, administrar: AdministrarPrivacidad, urlPanel: string) {
  proteger(api);
  const origen = new URL(urlPanel).origin;
  api.addHook("onRequest", async (p) => {
    if (p.method !== "GET" && p.headers.origin !== origen) throw new ErrorNoAutorizado("Origen del panel no autorizado.");
  });
  const params = z.object({ id: z.uuid() });
  api.get("/privacidad/solicitudes", async (p) => administrar.listar(actorDe(p), z.object({
    estado: z.enum(ESTADOS_PRIVACIDAD).optional(), barberiaId: z.uuid().optional(), desde: z.uuid().optional(),
  }).parse(p.query)));
  api.get("/privacidad/solicitudes/:id", async (p) => administrar.detalle(actorDe(p), params.parse(p.params).id));
  api.patch("/privacidad/solicitudes/:id", { bodyLimit: 8192 }, async (p, r) => {
    await administrar.gestionar(actorDe(p), params.parse(p.params).id, gestion.parse(p.body));
    return r.code(204).send();
  });
  api.post("/privacidad/solicitudes/:id/revision", { bodyLimit: 1024 }, async (p) => {
    const datos = z.strictObject({ confirmar: z.literal("PREPARAR"), version: z.number().int().nonnegative() }).safeParse(p.body);
    if (!datos.success) throw new ErrorValidacion("Escribe PREPARAR para confirmar la revisión de dependencias.");
    return administrar.preparar(actorDe(p), params.parse(p.params).id, datos.data.version);
  });
}
