import { createHash } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AdministrarWhatsapp } from "../../../application/bot-whatsapp/casos/administrar-whatsapp.js";
import type { AltaWhatsapp } from "../../../application/bot-whatsapp/casos/alta-whatsapp.js";
import type { ConversarWhatsapp } from "../../../application/bot-whatsapp/casos/conversar-whatsapp.js";
import { FUNCIONES_WHATSAPP } from "../../../application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { MOTORES_CONVERSACION } from "../../../application/bot-whatsapp/puertos/interpretador-conversacion.js";
import { ErrorNoAutorizado, ErrorNoEncontrado, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { RegistroAuditoria } from "../../../application/compartido/puertos/registro-auditoria.js";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { actorDe, requerirRol, sesionDe } from "../sesiones/requerir-administrador.js";

const nombrePlantilla = z.string().trim().regex(/^[a-z0-9_]{1,128}$/).nullable();
const ajustes = z.strictObject({
  chatbot: z.boolean(),
  bienvenida: z.string().trim().max(500),
  funciones: z.record(z.enum(FUNCIONES_WHATSAPP), z.boolean()),
  plantillas: z.strictObject({
    idioma: z.string().regex(/^[a-z]{2,3}(?:_[A-Z]{2})?$/),
    confirmacion: nombrePlantilla, recordatorio: nombrePlantilla, cancelacion: nombrePlantilla,
    equipo: nombrePlantilla, cierreCaja: nombrePlantilla,
    // Opcional: los ajustes guardados antes de la tarjeta de sellos no la traen.
    sellos: nombrePlantilla.optional().default(null),
  }),
});
const idMeta = z.string().trim().regex(/^\d{5,32}$/);
const conexion = z.strictObject({
  phoneNumberId: idMeta, wabaId: idMeta, numero: z.string().trim().regex(/^\+[1-9]\d{7,14}$/),
  expiraEn: z.iso.datetime({ offset: true }).nullable().transform((valor) => valor ? new Date(valor) : null),
});

interface Dependencias {
  administrar: AdministrarWhatsapp;
  simulador: ConversarWhatsapp | null;
  slugActivo: (barberiaId: string) => Promise<string | null>;
  consultarIa: (barberiaId: string) => Promise<unknown>;
  alta: {
    servicio: AltaWhatsapp | null;
    configuracion: { appId: string; configId: string; version: string; coexistencia: boolean } | null;
    origen: string;
    pendientes: string[];
  };
  auditoria: RegistroAuditoria;
}

const altaCompletada = z.strictObject({
  estado: z.string().regex(/^[\w-]{43}$/),
  codigo: z.string().min(1).max(4096).regex(/^[\w.-]+$/),
  wabaId: idMeta, phoneNumberId: idMeta, coexistencia: z.boolean(),
  pin: z.string().regex(/^\d{6}$/).optional(),
});

export function registrarRutasWhatsappAdmin(api: FastifyInstance, d: Dependencias): void {
  const base = "/barberias/:barberiaId/whatsapp";
  const soloSuperadmin = { onRequest: requerirRol(["SUPERADMIN"]) };
  api.get(base, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.header("Cache-Control", "no-store").send({
      ...await d.administrar.obtener(barberiaId), simuladorDisponible: !!d.simulador,
      altaMeta: { configuracion: d.alta.configuracion, pendientes: d.alta.pendientes },
    });
  });
  api.put(base, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await d.administrar.guardar(barberiaId, ajustes.parse(p.body)));
  });
  api.put(`${base}/conexion`, soloSuperadmin, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await d.administrar.conectar(barberiaId, conexion.parse(p.body)));
  });
  api.delete(`${base}/conexion`, soloSuperadmin, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.send(await d.administrar.revocar(barberiaId));
  });
  const soloPanel = { onRequest: async (p: FastifyRequest) => {
    if (p.headers.origin !== d.alta.origen) throw new ErrorNoAutorizado("Origen del panel no autorizado");
  } };
  api.post(`${base}/alta-meta`, soloPanel, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    if (!d.alta.configuracion || !d.alta.servicio) throw new ErrorReglaNegocio("Embedded Signup todavía no está habilitado");
    if (!await d.slugActivo(barberiaId)) throw new ErrorNoEncontrado("Barbería activa no encontrada");
    return r.header("Cache-Control", "no-store").send(await d.alta.servicio.iniciar({ barberiaId, sesionId: sesionDe(p).sesionId }));
  });
  api.post(`${base}/alta-meta/completar`, { ...soloPanel, bodyLimit: 8192 }, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    if (!d.alta.configuracion || !d.alta.servicio) throw new ErrorReglaNegocio("Embedded Signup todavía no está habilitado");
    if (!await d.slugActivo(barberiaId)) throw new ErrorNoEncontrado("Barbería activa no encontrada");
    const entrada = altaCompletada.parse(p.body);
    if (entrada.coexistencia && !d.alta.configuracion.coexistencia) throw new ErrorReglaNegocio("Coexistencia todavía no está habilitada");
    await d.alta.servicio.completar({ barberiaId, sesionId: sesionDe(p).sesionId }, entrada);
    await d.auditoria.registrar(actorDe(p), { accion: "whatsapp.vincular-meta", entidad: "barberia", entidadId: barberiaId, barberiaId });
    return r.code(204).send();
  });
  api.delete(`${base}/alta-meta`, soloPanel, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    if (!d.alta.servicio) throw new ErrorReglaNegocio("No se configuró la aplicación necesaria para desconectar esta cuenta");
    const estado = await d.alta.servicio.desconectar(barberiaId);
    await d.auditoria.registrar(actorDe(p), { accion: "whatsapp.desvincular-meta", entidad: "barberia", entidadId: barberiaId, barberiaId, detalles: { estado } });
    return r.send({ estado });
  });
  if (!d.simulador) return;
  const simulador = d.simulador;
  const entradaSimulada = z.strictObject({
    sesion: z.uuid(), texto: z.string().trim().min(1).max(500), motor: z.enum(MOTORES_CONVERSACION).default("reglas"),
  });
  api.get(`${base}/simulador-ia`, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.header("Cache-Control", "no-store").send(await d.consultarIa(barberiaId));
  });
  api.post(`${base}/simular`, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const { sesion, texto, motor } = entradaSimulada.parse(p.body);
    const interlocutor = `${sesionDe(p).administrador.id}:${sesion}:${motor}`;
    const slug = await d.slugActivo(barberiaId);
    if (!slug) throw new ErrorNoEncontrado("Barbería activa no encontrada");
    const { ajustes: config } = await d.administrar.obtener(barberiaId);
    // Número ficticio estable para esta conversación; el simulador no usa el transporte de Meta.
    const huella = createHash("sha256").update(interlocutor).digest().readBigUInt64BE();
    const telefono = `+999${(huella % 1_000_000_000_000n).toString().padStart(12, "0")}`;
    const respuesta = await simulador.ejecutar({
      barberiaId, slug, canal: "simulador", interlocutor, telefono, texto, nombre: "Cliente de prueba", motor,
      ajustes: config,
    });
    return r.send({ texto: respuesta.texto, paso: respuesta.estado.paso, abrirWeb: !!respuesta.abrirWeb,
      motor: respuesta.motor ?? "reglas", fallback: respuesta.fallback });
  });
}
