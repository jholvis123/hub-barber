import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { IaPorBarberia } from "../../../application/bot-whatsapp/casos/ia-por-barberia.js";
import { LIMITES_SEGURIDAD_CHAT, MODELOS_IA } from "../../../application/bot-whatsapp/puertos/configuracion-ia.js";
import { ErrorNoAutorizado, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { actorDe } from "../sesiones/requerir-administrador.js";
import type { DirectorioBarberias } from "../../../application/bot-whatsapp/puertos/directorio-barberias.js";
import type { ConversacionesWhatsapp } from "../../../application/bot-whatsapp/puertos/conversaciones-whatsapp.js";

const version = z.number().int().nonnegative().max(2_000_000_000);
const ajustesIa = z.strictObject({
  version, activa: z.boolean(), proveedor: z.enum(["reglas", "gemini", "openai", "deepseek"]),
  modelo: z.enum(["gemini-3.5-flash-lite", "gpt-6-luna", "deepseek-flash"]).nullable(),
  clave: z.string().trim().min(16).max(512).regex(/^[A-Za-z0-9._~-]+$/).optional(),
  nombre: z.string().trim().max(40), tono: z.enum(["cercano", "formal", "casual"]),
  saludo: z.string().trim().max(160), personalidad: z.string().trim().max(400),
  promptPersonalizado: z.string().trim().max(800).optional(),
  longitud: z.enum(["breve", "normal"]), emojis: z.boolean(),
  solicitudesDia: z.number().int().min(0).max(1000), solicitudesMes: z.number().int().min(0).max(20_000),
  tokensDia: z.number().int().min(0).max(2_000_000), tokensMes: z.number().int().min(0).max(30_000_000),
  mensajesMinuto: z.number().int().min(1).max(LIMITES_SEGURIDAD_CHAT.mensajesMinuto).optional(),
  consultasClienteDia: z.number().int().min(1).max(LIMITES_SEGURIDAD_CHAT.consultasClienteDia).optional(),
  maxCaracteres: z.number().int().min(100).max(LIMITES_SEGURIDAD_CHAT.maxCaracteres).optional(),
  salidaMaxima: z.number().int().min(64).max(LIMITES_SEGURIDAD_CHAT.salidaMaxima).optional(),
  memoriaMensajes: z.number().int().min(0).max(LIMITES_SEGURIDAD_CHAT.memoriaMensajes).optional(),
  memoriaHoras: z.number().int().min(1).max(72).optional(),
  pausaAbusoMinutos: z.number().int().min(1).max(LIMITES_SEGURIDAD_CHAT.pausaAbusoMinutos).optional(),
}).refine((a) => a.modelo === MODELOS_IA[a.proveedor], { message: "El modelo no corresponde al proveedor.", path: ["modelo"] });

export function registrarIaAdmin(api: FastifyInstance, ia: IaPorBarberia, origen: string, resumen: (id: string) => Promise<unknown>,
  directorio: Pick<DirectorioBarberias, "porId" | "porPhoneNumberId">,
  conversaciones: ConversacionesWhatsapp & Required<Pick<ConversacionesWhatsapp, "reiniciarHilo">>) {
  const base = "/barberias/:barberiaId/whatsapp/ia";
  const ambito = (p: FastifyRequest) => ({
    id: esquemaParamsBarberiaAdmin.parse(p.params).barberiaId,
    admin: { actor: actorDe(p) },
  });
  const mutacion = { bodyLimit: 8192, onRequest: async (p: FastifyRequest) => {
    if (p.headers.origin !== origen) throw new ErrorNoAutorizado("Origen del panel no autorizado.");
  } };
  api.get(base, async (p, r) => {
    const { admin, id } = ambito(p);
    const configuracion = await ia.consultar(admin, id);
    const barberia = await directorio.porId(id);
    const vinculada = barberia?.phoneNumberId ? await directorio.porPhoneNumberId(barberia.phoneNumberId) : null;
    const impedimentoWhatsapp = vinculada?.id !== id ? "numero-no-vinculado"
      : vinculada.ajustesWhatsapp?.atencionHumana || vinculada.ajustesWhatsapp?.modalidad === "manual" ? "atencion-humana"
      : !vinculada.ajustesWhatsapp?.chatbot || vinculada.ajustesWhatsapp.botHabilitado === false ? "chatbot-desactivado" : null;
    return r.header("Cache-Control", "no-store").send({ configuracion, impedimentoWhatsapp, consumo: await resumen(id) });
  });
  api.post(base, mutacion, async (p, r) => {
    const { admin, id } = ambito(p);
    const valido = ajustesIa.safeParse(p.body);
    if (!valido.success) throw new ErrorValidacion("Revisa el proveedor, el formato de la clave y los límites.");
    const { version, clave, modelo: _modelo, ...ajustes } = valido.data;
    await ia.guardar(admin, id, version, ajustes, clave);
    return r.code(204).send();
  });
  api.post(`${base}/eliminar`, mutacion, async (p, r) => {
    const { admin, id } = ambito(p);
    await ia.eliminar(admin, id, z.strictObject({ version }).parse(p.body).version);
    return r.code(204).send();
  });
  api.post(`${base}/probar`, mutacion, async (p, r) => {
    const { admin, id } = ambito(p);
    return r.header("Cache-Control", "no-store").send(await ia.probar(admin, id, z.strictObject({ version }).parse(p.body).version));
  });
  api.post(`${base}/simular`, mutacion, async (p, r) => {
    const { admin, id } = ambito(p);
    return r.header("Cache-Control", "no-store").send(await ia.simular(admin, id, z.strictObject({ version }).parse(p.body).version));
  });
  api.post(`${base}/simular/turno`, mutacion, async (p, r) => {
    const { admin, id } = ambito(p);
    const datos = z.strictObject({ version, sesion: z.uuid(), mensaje: z.string().trim().min(1).max(2000), ficticio: z.literal(true) }).parse(p.body);
    return r.header("Cache-Control", "no-store")
      .send(await ia.turnoFicticio(admin, id, datos.version, datos.sesion, datos.mensaje, conversaciones));
  });
  api.post(`${base}/memoria/:hiloId/reiniciar`, mutacion, async (p, r) => {
    const { admin, id } = ambito(p);
    const { hiloId } = z.object({ hiloId: z.uuid() }).parse(p.params);
    z.strictObject({ confirmar: z.literal(true) }).parse(p.body);
    await conversaciones.reiniciarHilo(id, hiloId, admin.actor, new Date());
    return r.code(204).send();
  });
  api.post(`${base}/aprobar`, mutacion, async (p, r) => {
    const { admin, id } = ambito(p);
    const datos = z.strictObject({ version, aprobar: z.boolean() }).parse(p.body);
    await ia.aprobar(admin, id, datos.version, datos.aprobar);
    return r.code(204).send();
  });
}
