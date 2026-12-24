import type { RecordatorioRedes } from "../../../application/bot-whatsapp/casos/recordatorio-redes.js";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AdministrarGuion } from "../../../application/bot-whatsapp/casos/administrar-guion.js";
import { ErrorNoAutorizado, ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";
import { actorDe } from "../sesiones/requerir-administrador.js";

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const texto = (max: number) => z.string().trim().max(max).nullable();
const tramo = z.strictObject({ abre: hora, cierra: hora }).refine((t) => t.abre < t.cierra, "La hora de cierre debe ser después de la de apertura").nullable();

/** La ficha que llena el dueño o el superadmin. Lo que falta va en null: el bot dice que no tiene el dato. */
export const esquemaFichaBot = z.strictObject({
  horario: z.strictObject({ lunes: tramo, martes: tramo, miercoles: tramo, jueves: tramo, viernes: tramo, sabado: tramo, domingo: tramo }).nullable(),
  feriados: z.array(z.strictObject({ fecha, nombre: z.string().trim().min(1).max(60) })).max(60),
  pagos: z.strictObject({ efectivo: z.boolean(), qr: z.boolean(), tarjeta: z.boolean(), transferencia: z.boolean() }).nullable(),
  adelanto: z.strictObject({ pide: z.boolean(), montoCentavos: z.number().int().positive().max(10_000_000).nullable() }).nullable(),
  factura: z.boolean().nullable(),
  toleranciaMin: z.number().int().min(0).max(120).nullable(),
  sinCita: z.boolean().nullable(),
  domicilio: z.boolean().nullable(),
  /** Ya no se usa: las referencias se editan en la Ubicación de la barbería. Se acepta para paneles viejos. */
  referencias: texto(300).optional(),
  parqueo: texto(300),
  redes: z.strictObject({ instagram: texto(60), facebook: texto(120), tiktok: texto(60) }),
  /** Opcional para paneles viejos: si falta, queda activado. */
  invitarRedes: z.boolean().optional(),
  recordatorioRedes: z.boolean().optional(),
  promociones: z.array(z.strictObject({ titulo: z.string().trim().min(1).max(80), detalle: z.string().trim().max(300), hasta: fecha.nullable() })).max(10),
  preguntas: z.array(z.strictObject({ pregunta: z.string().trim().min(3).max(120), frases: z.array(z.string().trim().min(3).max(120)).max(10),
    respuesta: z.string().trim().min(1).max(600) })).max(20),
});

const ajusteVariante = z.strictObject({
  texto: z.string().max(1000).optional(), botones: z.array(z.string().trim().min(1).max(20)).max(3).optional(),
  enlace: z.string().trim().min(1).max(20).optional(), pie: z.string().max(60).optional(), foto: z.boolean().optional(),
});
const contenidoGuion = z.strictObject({
  situaciones: z.record(z.string().regex(/^[a-z_]{2,40}$/), z.strictObject({
    activa: z.boolean().optional(),
    frasesExtra: z.array(z.string().trim().min(2).max(160)).max(200).optional(),
    variantes: z.record(z.string().regex(/^[a-z_]{2,40}$/), ajusteVariante).optional(),
  })),
});
const situacion = z.string().regex(/^[a-z_]{2,40}$/);
const normalizado = z.string().min(1).max(300);

/** Guion general del bot: solo el superadmin. Las escrituras exigen el origen del panel. */
export function registrarRutasGuionBot(api: FastifyInstance, guion: AdministrarGuion, origenPanel: string): void {
  const soloPanel = { onRequest: async (p: FastifyRequest) => {
    if (p.headers.origin !== origenPanel) throw new ErrorNoAutorizado("Origen del panel no autorizado");
  } };
  const base = "/guion-bot";

  api.get(base, async () => guion.obtener());
  api.put(`${base}/borrador`, soloPanel, async (p) =>
    guion.guardarBorrador(actorDe(p), z.strictObject({ contenido: contenidoGuion }).parse(p.body).contenido));
  api.delete(`${base}/borrador`, soloPanel, async (p, r) => {
    await guion.descartar(actorDe(p));
    return r.status(204).send();
  });
  api.post(`${base}/publicar`, soloPanel, async (p) =>
    guion.publicar(actorDe(p), z.strictObject({ nota: z.string().trim().max(200).nullable().optional() }).parse(p.body ?? {}).nota ?? null));
  api.get(`${base}/versiones`, async () => ({ versiones: await guion.versiones() }));
  api.post(`${base}/versiones/:version/restaurar`, soloPanel, async (p) =>
    guion.restaurar(actorDe(p), z.object({ version: z.coerce.number().int().positive() }).parse(p.params).version));
  api.post(`${base}/previsualizar`, soloPanel, async (p) => {
    const e = z.strictObject({ situacion, variante: situacion.optional(), barberiaId: z.uuid().nullable().optional(), contenido: contenidoGuion.optional() })
      .parse(p.body);
    return guion.previsualizar(e);
  });
  api.post(`${base}/probar`, soloPanel, async (p) =>
    guion.probar(z.strictObject({ contenido: contenidoGuion.optional() }).parse(p.body ?? {}).contenido));
  api.get(`${base}/no-entendidas`, async () => ({ grupos: await guion.noEntendidas() }));
  api.post(`${base}/no-entendidas/asignar`, soloPanel, async (p) => {
    const e = z.strictObject({ normalizado, situacion, frase: z.string().trim().min(2).max(160) }).parse(p.body);
    return guion.asignar(actorDe(p), e.normalizado, e.situacion, e.frase);
  });
  api.post(`${base}/no-entendidas/ignorar`, soloPanel, async (p) =>
    guion.ignorar(actorDe(p), z.strictObject({ normalizado }).parse(p.body).normalizado));
  api.get(`${base}/fichas`, async () => ({ barberias: await guion.estadoFichas() }));
}

/** Ficha del bot de una barbería: el superadmin o su dueño. */
export function registrarRutasFichaBot(
  api: FastifyInstance, guion: AdministrarGuion, origenPanel: string,
  redes?: Pick<RecordatorioRedes, "resumen">,
): void {
  const base = "/barberias/:barberiaId/ficha-bot";
  api.get(base, async (p) => guion.ficha(esquemaParamsBarberiaAdmin.parse(p.params).barberiaId));
  // Recordatorio mensual de redes: cuántos lo recibirían, cuántos pidieron no recibir más y si la plantilla está lista.
  if (redes) {
    api.get(`${base}/recordatorio-redes`, async (p, r) => {
      const resumen = await redes.resumen(esquemaParamsBarberiaAdmin.parse(p.params).barberiaId);
      if (!resumen) throw new ErrorNoEncontrado("Barbería no encontrada");
      return r.header("Cache-Control", "no-store").send(resumen);
    });
  }
  api.put(base, { onRequest: async (p: FastifyRequest) => {
    if (p.headers.origin !== origenPanel) throw new ErrorNoAutorizado("Origen del panel no autorizado");
  } }, async (p) => guion.guardarFicha(actorDe(p), esquemaParamsBarberiaAdmin.parse(p.params).barberiaId, esquemaFichaBot.parse(p.body)));
}
