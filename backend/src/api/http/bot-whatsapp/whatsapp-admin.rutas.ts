import { createHash } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AdministrarWhatsapp } from "../../../application/bot-whatsapp/casos/administrar-whatsapp.js";
import type { AltaWhatsapp } from "../../../application/bot-whatsapp/casos/alta-whatsapp.js";
import type { ConversarWhatsapp } from "../../../application/bot-whatsapp/casos/conversar-whatsapp.js";
import { vistaPreviaConversacion } from "../../../application/bot-whatsapp/mensajes/presentacion.js";
import type { SincronizarCoexistencia } from "../../../application/bot-whatsapp/casos/sincronizar-coexistencia.js";
import { USOS_PLANTILLA, type PlantillasWhatsapp } from "../../../application/bot-whatsapp/casos/plantillas-whatsapp.js";
import { FUNCIONES_WHATSAPP } from "../../../application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { MOTORES_CONVERSACION } from "../../../application/bot-whatsapp/puertos/interpretador-conversacion.js";
import { ErrorNoAutorizado, ErrorNoEncontrado, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { RegistroAuditoria } from "../../../application/compartido/puertos/registro-auditoria.js";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { actorDe, sesionDe } from "../sesiones/requerir-administrador.js";

const nombrePlantilla = z.string().trim().regex(/^[a-z0-9_]{1,128}$/).nullable();
const idiomaPlantilla = z.string().regex(/^[a-z]{2,3}(?:_[A-Z]{2})?$/);
const asignaciones = z.strictObject({
  idioma: idiomaPlantilla, confirmacion: nombrePlantilla, recordatorio: nombrePlantilla, cancelacion: nombrePlantilla,
  equipo: nombrePlantilla, cierreCaja: nombrePlantilla, sellos: nombrePlantilla,
  // Opcional: los paneles abiertos antes del recordatorio de redes no la envían.
  redes: nombrePlantilla.optional().default(null),
});
const ajustes = z.strictObject({
  chatbot: z.boolean(),
  transcribirVoz: z.boolean().optional(),
  botHabilitado: z.boolean().optional(),
  recordatorios: z.boolean().optional(),
  horasRecordatorio: z.number().int().min(1).max(168).nullable().optional(),
  atencionHumana: z.boolean().optional(),
  modalidad: z.enum(["automatica", "manual", "mixta"]).optional(),
  pausaMinutos: z.union([z.literal(15), z.literal(30), z.literal(60)]).nullable().optional(),
  bienvenida: z.string().trim().max(500),
  funciones: z.record(z.enum(FUNCIONES_WHATSAPP), z.boolean()),
  plantillas: asignaciones.extend({
    // Opcional: los ajustes guardados antes de la tarjeta de sellos no la traen.
    sellos: nombrePlantilla.optional().default(null),
  }),
  presentacion: z.strictObject({ interactivos: z.boolean(), imagenes: z.enum(["todas", "tarjeta", "ninguna"]) }).optional(),
  /** Ya no se usa (las citas nuevas van siempre a la web); se acepta para paneles abiertos antes del cambio. */
  reservarEnChat: z.boolean().optional(),
});
const idMeta = z.string().trim().regex(/^\d{5,32}$/);
const conexion = z.strictObject({
  phoneNumberId: idMeta, wabaId: idMeta, numero: z.string().trim().regex(/^\+[1-9]\d{7,14}$/),
  expiraEn: z.iso.datetime({ offset: true }).nullable().transform((valor) => valor ? new Date(valor) : null),
  token: z.string().trim().min(16).max(4096).regex(/^[A-Za-z0-9._~+/-]+=*$/).optional(),
});

interface Dependencias {
  administrar: AdministrarWhatsapp;
  simulador: ConversarWhatsapp | null;
  slugBarberia: (barberiaId: string) => Promise<string | null>;
  consultarIa: (barberiaId: string) => Promise<unknown>;
  alta: {
    servicio: AltaWhatsapp | null;
    configuracion: { appId: string; configId: string; version: string; coexistencia: boolean } | null;
    origen: string;
    pendientes: string[];
    plantillas: PlantillasWhatsapp | null;
    sincronizacion: SincronizarCoexistencia | null;
    tokenActivo: (barberiaId: string, phoneNumberId: string) => Promise<string | null>;
  };
  auditoria: RegistroAuditoria;
}

const estadoAlta = z.string().regex(/^[\w-]{43}$/);
const pinAlta = z.string().regex(/^\d{6}$/).optional();
const altaCompletada = z.strictObject({
  estado: estadoAlta,
  codigo: z.string().min(1).max(4096).regex(/^[\w.-]+$/),
  wabaId: idMeta, phoneNumberId: idMeta.optional(), coexistencia: z.boolean(),
  pin: pinAlta, migrarManual: z.boolean().optional(),
  consentimiento: z.strictObject({ contactos: z.boolean(), historial: z.boolean() }).optional(),
}).refine((entrada) => entrada.coexistencia || !!entrada.phoneNumberId, { path: ["phoneNumberId"], message: "Selecciona un número." });

export function registrarRutasWhatsappAdmin(api: FastifyInstance, d: Dependencias): void {
  const base = "/barberias/:barberiaId/whatsapp";
  const soloPanel = { onRequest: async (p: FastifyRequest) => {
    if (p.headers.origin !== d.alta.origen) throw new ErrorNoAutorizado("Origen del panel no autorizado");
  } };
  const auditar = (p: FastifyRequest, barberiaId: string, accion: string) =>
    d.auditoria.registrar(actorDe(p), { accion, entidad: "barberia", entidadId: barberiaId, barberiaId });
  api.get(base, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const info = await d.administrar.obtener(barberiaId);
    return r.header("Cache-Control", "no-store").send({
      ...info, simuladorDisponible: !!d.simulador,
      altaMeta: { configuracion: d.alta.configuracion, pendientes: d.alta.pendientes },
    });
  });
  api.put(base, soloPanel, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const datos = ajustes.parse(p.body);
    const resultado = await d.administrar.guardar(barberiaId, datos);
    await auditar(p, barberiaId, "whatsapp.configurar");
    return r.header("Cache-Control", "no-store").send(resultado);
  });
  api.put(`${base}/conexion`, { ...soloPanel, bodyLimit: 6000 }, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const entrada = conexion.safeParse(p.body);
    if (!entrada.success) throw new ErrorReglaNegocio("Revisa los datos de Meta y el formato de la credencial.");
    const { token, ...datos } = entrada.data;
    const resultado = await d.administrar.conectar(barberiaId, datos, token);
    await auditar(p, barberiaId, "whatsapp.conectar-manual");
    return r.header("Cache-Control", "no-store").send(resultado);
  });
  api.delete(`${base}/conexion`, soloPanel, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const resultado = await d.administrar.revocar(barberiaId);
    await auditar(p, barberiaId, "whatsapp.desvincular-manual");
    return r.header("Cache-Control", "no-store").send(resultado);
  });
  api.post(`${base}/conexion/liberar`, { ...soloPanel, bodyLimit: 1024 }, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const { phoneNumberId } = z.strictObject({ phoneNumberId: idMeta, confirmar: z.literal(true) }).parse(p.body);
    await d.administrar.liberar(barberiaId, phoneNumberId, actorDe(p));
    return r.code(204).send();
  });
  api.post(`${base}/alta-meta/sincronizacion`, { ...soloPanel, bodyLimit: 1024 }, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const { accion } = z.strictObject({ accion: z.enum(["iniciar", "retirar"]) }).parse(p.body);
    if (!d.alta.sincronizacion || !await d.slugBarberia(barberiaId)) throw new ErrorReglaNegocio("No hay una cuenta de coexistencia disponible.");
    if (accion === "iniciar") await d.alta.sincronizacion.iniciar(barberiaId);
    else await d.alta.sincronizacion.retirar(barberiaId);
    await d.auditoria.registrar(actorDe(p), {
      accion: `whatsapp.${accion}-sincronizacion`, entidad: "barberia", entidadId: barberiaId, barberiaId,
    });
    return r.code(204).send();
  });
  const plantillasDe = async (p: FastifyRequest) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    if (!d.alta.plantillas || !await d.slugBarberia(barberiaId)) throw new ErrorReglaNegocio("El catálogo de Meta no está disponible.");
    return { barberiaId, plantillas: d.alta.plantillas };
  };
  api.get(`${base}/plantillas-meta`, async (p, r) => {
    const { barberiaId, plantillas } = await plantillasDe(p);
    const { desde } = z.strictObject({ desde: z.string().max(2048).optional() }).parse(p.query);
    return r.header("Cache-Control", "no-store").send(await plantillas.listar(barberiaId, desde));
  });
  api.post(`${base}/plantillas-meta`, { ...soloPanel, bodyLimit: 2048 }, async (p, r) => {
    const { barberiaId, plantillas } = await plantillasDe(p);
    const datos = z.strictObject({ uso: z.enum(USOS_PLANTILLA), nombre: nombrePlantilla.unwrap(),
      idioma: z.string().regex(/^es(?:_[A-Z]{2})?$/) }).parse(p.body);
    const resultado = await plantillas.crear(barberiaId, datos);
    await d.auditoria.registrar(actorDe(p), { accion: "whatsapp.enviar-plantilla", entidad: "barberia", entidadId: barberiaId, barberiaId });
    return r.code(201).send(resultado);
  });
  api.post(`${base}/plantillas-meta/asociar`, { ...soloPanel, bodyLimit: 4096 }, async (p, r) => {
    const { barberiaId, plantillas } = await plantillasDe(p);
    await plantillas.asociar(barberiaId, asignaciones.parse(p.body));
    await d.auditoria.registrar(actorDe(p), { accion: "whatsapp.asociar-plantillas", entidad: "barberia", entidadId: barberiaId, barberiaId });
    return r.code(204).send();
  });
  api.post(`${base}/verificar`, soloPanel, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    if (!await d.slugBarberia(barberiaId)) throw new ErrorNoEncontrado("Barbería no encontrada");
    const info = await d.administrar.obtener(barberiaId);
    if (info.origen === "manual") await d.administrar.comprobarManual(barberiaId);
    else {
      if (!d.alta.servicio || !info.phoneNumberId || !info.wabaId) throw new ErrorReglaNegocio("No existe una cuenta que verificar.");
      const token = await d.alta.tokenActivo(barberiaId, info.phoneNumberId);
      if (!token) throw new ErrorReglaNegocio("La autorización ya no está vigente. Reconecta desde el panel.");
      await d.alta.servicio.comprobar({ phoneNumberId: info.phoneNumberId, wabaId: info.wabaId, coexistencia: info.coexistencia }, token);
    }
    await auditar(p, barberiaId, "whatsapp.verificar");
    return r.code(204).send();
  });
  api.post(`${base}/alta-meta`, soloPanel, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    if (!d.alta.configuracion || !d.alta.servicio) throw new ErrorReglaNegocio("Embedded Signup todavía no está habilitado");
    if (!await d.slugBarberia(barberiaId)) throw new ErrorNoEncontrado("Barbería no encontrada");
    return r.header("Cache-Control", "no-store").send(await d.alta.servicio.iniciar({ barberiaId, sesionId: sesionDe(p).sesionId }));
  });
  api.post(`${base}/alta-meta/completar`, { ...soloPanel, bodyLimit: 8192 }, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    if (!d.alta.configuracion || !d.alta.servicio) throw new ErrorReglaNegocio("Embedded Signup todavía no está habilitado");
    if (!await d.slugBarberia(barberiaId)) throw new ErrorNoEncontrado("Barbería no encontrada");
    const entrada = altaCompletada.parse(p.body);
    if (entrada.coexistencia && !d.alta.configuracion.coexistencia) throw new ErrorReglaNegocio("Coexistencia todavía no está habilitada");
    const resultado = await d.alta.servicio.completar({ barberiaId, sesionId: sesionDe(p).sesionId }, entrada, !!entrada.migrarManual);
    if (resultado === "pin-requerido") return r.code(202).send({ estado: resultado });
    await d.auditoria.registrar(actorDe(p), { accion: "whatsapp.vincular-meta", entidad: "barberia", entidadId: barberiaId, barberiaId });
    return r.code(204).send();
  });
  api.post(`${base}/alta-meta/reintentar`, { ...soloPanel, bodyLimit: 2048 }, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    if (!d.alta.configuracion || !d.alta.servicio || !await d.slugBarberia(barberiaId)) throw new ErrorReglaNegocio("El alta no está disponible.");
    const { estado, pin, migrarManual } = z.strictObject({ estado: estadoAlta, pin: pinAlta, migrarManual: z.boolean().optional() }).parse(p.body);
    const resultado = await d.alta.servicio.reintentar({ barberiaId, sesionId: sesionDe(p).sesionId }, estado, !!migrarManual, pin);
    if (resultado === "pin-requerido") return r.code(202).send({ estado: resultado });
    await d.auditoria.registrar(actorDe(p), { accion: "whatsapp.vincular-meta", entidad: "barberia", entidadId: barberiaId, barberiaId });
    return r.code(204).send();
  });
  api.post(`${base}/alta-meta/cancelar`, { ...soloPanel, bodyLimit: 2048 }, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const { estado } = z.strictObject({ estado: estadoAlta }).parse(p.body);
    await d.alta.servicio?.cancelar({ barberiaId, sesionId: sesionDe(p).sesionId }, estado);
    await auditar(p, barberiaId, "whatsapp.cancelar-alta");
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
  api.post(`${base}/simular`, soloPanel, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    const { sesion, texto, motor } = entradaSimulada.parse(p.body);
    const interlocutor = `${sesionDe(p).administrador.id}:${sesion}:${motor}`;
    const slug = await d.slugBarberia(barberiaId);
    if (!slug) throw new ErrorNoEncontrado("Barbería no encontrada");
    const { ajustes: config } = await d.administrar.obtener(barberiaId);
    // Número ficticio estable para esta conversación; el simulador no usa el transporte de Meta.
    const huella = createHash("sha256").update(interlocutor).digest().readBigUInt64BE();
    const telefono = `+999${(huella % 1_000_000_000_000n).toString().padStart(12, "0")}`;
    const respuesta = await simulador.ejecutar({
      barberiaId, slug, canal: "simulador", interlocutor, telefono, texto, nombre: "Cliente de prueba", motor,
      ajustes: config,
    });
    return r.send({ texto: respuesta.texto, paso: respuesta.estado.paso, abrirWeb: !!respuesta.abrirWeb,
      vista: vistaPreviaConversacion(respuesta, config),
      motor: respuesta.motor ?? "reglas", fallback: respuesta.fallback });
  });
}
