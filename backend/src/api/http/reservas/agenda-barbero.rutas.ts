import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { ConsultarAgendaBarbero } from "../../../application/reservas/casos/consultar-agenda-barbero.js";
import { requerirRol, sesionDe } from "../sesiones/requerir-administrador.js";

const consulta = z.strictObject({ dia: z.iso.date().optional(), vista: z.enum(["dia", "semana"]).optional() });

export function registrarRutaAgendaBarbero(api: FastifyInstance, caso: ConsultarAgendaBarbero) {
  api.get("/mi-agenda", { onRequest: requerirRol(["BARBERO"]) }, async (p, r) => {
    const { dia, vista } = consulta.parse(p.query);
    const agenda = await caso.ejecutar(sesionDe(p).administrador, dia, vista);
    return r.header("Cache-Control", "no-store").send(agenda);
  });
}
