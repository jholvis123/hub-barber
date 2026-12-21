import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AtencionWhatsapp } from "../../../application/bot-whatsapp/casos/atencion-whatsapp.js";
import type { RegistroAuditoria } from "../../../application/compartido/puertos/registro-auditoria.js";
import { ErrorNoAutorizado } from "../../../domain/compartido/error-dominio.js";
import { actorDe } from "../sesiones/requerir-administrador.js";

export function registrarAtencionAdmin(api: FastifyInstance, atencion: AtencionWhatsapp, origen: string, auditoria: RegistroAuditoria) {
  const base = "/barberias/:barberiaId/whatsapp/bandeja";
  const ids = z.object({ barberiaId: z.uuid(), id: z.uuid() });
  const mutacion = { bodyLimit: 6000, onRequest: async (p: FastifyRequest) => {
    if (p.headers.origin !== origen) throw new ErrorNoAutorizado("Origen del panel no autorizado.");
  } };
  api.get(base, async (p, r) => {
    const { barberiaId } = ids.pick({ barberiaId: true }).parse(p.params);
    const { despues } = z.object({ despues: z.uuid().optional() }).parse(p.query);
    return r.header("Cache-Control", "no-store").send(await atencion.listar(barberiaId, despues));
  });
  api.get(`${base}/pendientes`, async (p, r) => {
    const { barberiaId } = ids.pick({ barberiaId: true }).parse(p.params);
    return r.header("Cache-Control", "no-store").send(await atencion.pendientes(barberiaId));
  });
  api.get(`${base}/:id`, async (p, r) => {
    const { barberiaId, id } = ids.parse(p.params);
    const { antes } = z.object({ antes: z.uuid().optional() }).parse(p.query);
    return r.header("Cache-Control", "no-store").send(await atencion.leer(barberiaId, id, antes));
  });
  api.post(`${base}/:id/atencion`, mutacion, async (p, r) => {
    const { barberiaId, id } = ids.parse(p.params);
    const decision = z.discriminatedUnion("accion", [
      z.strictObject({ accion: z.literal("pausar"), minutos: z.union([z.literal(15), z.literal(30), z.literal(60)]).optional() }),
      z.strictObject({ accion: z.literal("reanudar") }),
    ]).parse(p.body);
    const { accion } = decision;
    await atencion.decidir(barberiaId, id, accion, accion === "pausar" ? decision.minutos : undefined);
    await auditoria.registrar(actorDe(p), { accion: `whatsapp.${accion}-hilo`, entidad: "hilo-whatsapp", entidadId: id, barberiaId });
    return r.code(204).send();
  });
  api.post(`${base}/:id/responder`, mutacion, async (p, r) => {
    const { barberiaId, id } = ids.parse(p.params);
    const { operacion, texto } = z.strictObject({ operacion: z.uuid(), texto: z.string().trim().min(1).max(1500) }).parse(p.body);
    await atencion.responder(barberiaId, id, operacion, texto);
    await auditoria.registrar(actorDe(p), { accion: "whatsapp.respuesta-humana", entidad: "hilo-whatsapp", entidadId: id, barberiaId });
    return r.code(204).send();
  });
}
