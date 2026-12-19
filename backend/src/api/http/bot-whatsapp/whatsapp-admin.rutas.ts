import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AdministrarWhatsapp } from "../../../application/bot-whatsapp/casos/administrar-whatsapp.js";
import type { ConversarWhatsapp } from "../../../application/bot-whatsapp/casos/conversar-whatsapp.js";
import { FUNCIONES_WHATSAPP } from "../../../application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { MOTORES_CONVERSACION } from "../../../application/bot-whatsapp/puertos/interpretador-conversacion.js";
import { ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { requerirRol, sesionDe } from "../sesiones/requerir-administrador.js";

const nombrePlantilla = z.string().trim().regex(/^[a-z0-9_]{1,128}$/).nullable();
const ajustes = z.strictObject({
  chatbot: z.boolean(),
  bienvenida: z.string().trim().max(500),
  funciones: z.record(z.enum(FUNCIONES_WHATSAPP), z.boolean()),
  plantillas: z.strictObject({
    idioma: z.string().regex(/^[a-z]{2,3}(?:_[A-Z]{2})?$/),
    confirmacion: nombrePlantilla, recordatorio: nombrePlantilla, cancelacion: nombrePlantilla,
    equipo: nombrePlantilla, cierreCaja: nombrePlantilla,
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
}

export function registrarRutasWhatsappAdmin(api: FastifyInstance, d: Dependencias): void {
  const base = "/barberias/:barberiaId/whatsapp";
  const soloSuperadmin = { onRequest: requerirRol(["SUPERADMIN"]) };
  api.get(base, async (p, r) => {
    const { barberiaId } = esquemaParamsBarberiaAdmin.parse(p.params);
    return r.header("Cache-Control", "no-store").send({
      ...await d.administrar.obtener(barberiaId), simuladorDisponible: !!d.simulador,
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
