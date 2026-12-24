import { createHmac } from "node:crypto";
import Fastify from "fastify";
import { afterEach, expect, it, vi } from "vitest";
import { registrarRutasWhatsapp } from "../../../src/api/http/bot-whatsapp/whatsapp.rutas.js";
import { WebhookControlador } from "../../../src/api/http/bot-whatsapp/webhook.controlador.js";
import { AtenderMensajeEntrante } from "../../../src/application/bot-whatsapp/casos/atender-mensaje-entrante.js";
import { EnviadorMensajes } from "../../../src/application/bot-whatsapp/casos/enviador-mensajes.js";
import type { BarberiaMensajeria } from "../../../src/application/bot-whatsapp/puertos/directorio-barberias.js";
import { CanalWhatsappCloud, ErrorWhatsapp } from "../../../src/infrastructure/mensajeria/whatsapp/canal-whatsapp-cloud.js";
import { firmaWebhookValida } from "../../../src/infrastructure/mensajeria/whatsapp/firma-webhook.js";
import { FirmadorEnlacesJose } from "../../../src/infrastructure/seguridad/firmador-enlaces-jose.js";

const TOKEN = "token-ficticio";
const SECRET = "app-secret-ficticio";
const PHONE_NUMBER_ID = "100000000000001";
const TELEFONO = "12025550101";
const RUTA = "/api/whatsapp/webhook";
const barberia: BarberiaMensajeria = {
  id: "b1", slug: "demo", nombre: "Barbería Demo", direccion: null,
  zonaHoraria: "America/La_Paz", phoneNumberId: PHONE_NUMBER_ID, temaId: "base", colorPrimario: null,
};

afterEach(() => vi.unstubAllGlobals());

it("recibe el webhook firmado y envía la invitación mediante Graph API v25.0 una sola vez", async () => {
  const pedir = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ messages: [{ id: "wamid.saliente" }] }));
  vi.stubGlobal("fetch", pedir);

  const registrarSaliente = vi.fn(async () => {});
  const registro = {
    registrarEntrante: vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false),
    registrarSaliente,
    ultimoEntrante: async () => null,
  };
  const firmador = new FirmadorEnlacesJose("secreto-ficticio-de-enlaces-para-la-prueba");
  const porPhoneNumberId = vi.fn(async (id: string) => id === PHONE_NUMBER_ID ? barberia : null);
  const atender = new AtenderMensajeEntrante({
    directorio: {
      porPhoneNumberId,
      porId: async () => null,
      contactosEquipo: async () => [],
      telefonoDueno: async () => null,
      esDelEquipo: async () => false,
    },
    registro,
    reservas: { obtener: async () => null, confirmar: async () => {}, cancelar: async () => {} },
    firmador,
    enviador: new EnviadorMensajes(new CanalWhatsappCloud({ token: TOKEN, versionApi: "v25.0" }), registro),
    config: { urlFrontend: "https://reservas.example.invalid" },
  });
  const webhook = new WebhookControlador(atender, {
    tokenVerificacion: "verificacion-ficticia",
    verificarFirma: (crudo, firma) => firmaWebhookValida(crudo, firma, SECRET),
  });
  const app = Fastify();
  await app.register(async (api) => registrarRutasWhatsapp(api, webhook), { prefix: "/api" });

  const payload = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [{ changes: [{ field: "messages", value: {
      metadata: { phone_number_id: PHONE_NUMBER_ID },
      contacts: [{ wa_id: TELEFONO, profile: { name: "Cliente de prueba" } }],
      messages: [{ id: "wamid.entrante", from: TELEFONO, timestamp: "1781200000", type: "text", text: { body: "Hola" } }],
    } }] }],
  }, null, 2);
  const firma = "sha256=" + createHmac("sha256", SECRET).update(payload).digest("hex");

  try {
    const challenge = await app.inject(`${RUTA}?hub.mode=subscribe&hub.verify_token=verificacion-ficticia&hub.challenge=prueba`);
    expect(challenge.statusCode).toBe(200);
    expect(challenge.body).toBe("prueba");
    expect((await app.inject(`${RUTA}?hub.mode=subscribe&hub.verify_token=incorrecto&hub.challenge=prueba`)).statusCode).toBe(403);

    const post = (signature: string) => app.inject({
      method: "POST", url: RUTA, payload,
      headers: { "content-type": "application/json", "x-hub-signature-256": signature },
    });
    expect((await post("sha256=invalida")).statusCode).toBe(401);
    expect(porPhoneNumberId).not.toHaveBeenCalled();
    expect(pedir).not.toHaveBeenCalled();

    expect((await post(firma)).json()).toEqual({ ok: true });
    expect((await post(firma)).json()).toEqual({ ok: true });
    expect(porPhoneNumberId).toHaveBeenCalledWith(PHONE_NUMBER_ID);
    expect(pedir).toHaveBeenCalledExactlyOnceWith(
      `https://graph.facebook.com/v25.0/${PHONE_NUMBER_ID}/messages`,
      expect.objectContaining({
        method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
      }),
    );
    const cuerpo = JSON.parse(String(pedir.mock.calls[0]?.[1]?.body));
    expect(cuerpo).toMatchObject({
      messaging_product: "whatsapp", recipient_type: "individual", to: TELEFONO, type: "interactive",
      interactive: { type: "cta_url", action: { name: "cta_url", parameters: { url: expect.any(String) } } },
    });
    const url = new URL(cuerpo.interactive.action.parameters.url);
    expect(url.pathname).toBe("/demo");
    expect(await firmador.leerInvitacion(url.searchParams.get("t")!)).toMatchObject({
      barberiaId: barberia.id, telefono: `+${TELEFONO}`,
    });
    expect(registrarSaliente).toHaveBeenCalledExactlyOnceWith(barberia.id, `+${TELEFONO}`, "wamid.saliente", expect.any(Object), PHONE_NUMBER_ID);
  } finally {
    await app.close();
  }
});

it("sube la tarjeta al número configurado antes de adjuntarla a los botones", async () => {
  const pedir = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ id: "media-prueba" }))
    .mockResolvedValueOnce(Response.json({ messages: [{ id: "wamid.tarjeta" }] }));
  vi.stubGlobal("fetch", pedir);
  const canal = new CanalWhatsappCloud({ token: TOKEN, versionApi: "v25.0" });

  expect(await canal.enviar(PHONE_NUMBER_ID, `+${TELEFONO}`, {
    tipo: "botones", cuerpo: "Cita de prueba", imagen: new Uint8Array([1]),
    botones: [{ id: "confirmar:reserva-prueba", titulo: "Confirmar" }],
  })).toEqual({ waMessageId: "wamid.tarjeta" });

  const base = `https://graph.facebook.com/v25.0/${PHONE_NUMBER_ID}`;
  const [[urlMedia, media], [urlMensaje, mensaje]] = pedir.mock.calls as [Parameters<typeof fetch>, Parameters<typeof fetch>];
  expect(urlMedia).toBe(`${base}/media`);
  expect(media?.method).toBe("POST");
  const formulario = media?.body as FormData;
  expect(formulario.get("messaging_product")).toBe("whatsapp");
  expect(formulario.get("file")).toMatchObject({ type: "image/png", name: "tarjeta.png" });
  expect(urlMensaje).toBe(`${base}/messages`);
  expect(JSON.parse(String(mensaje?.body))).toMatchObject({
    type: "interactive", interactive: {
      type: "button", header: { type: "image", image: { id: "media-prueba" } },
      action: { buttons: [{ type: "reply", reply: { id: "confirmar:reserva-prueba", title: "Confirmar" } }] },
    },
  });
});

it("plantilla con imagen y botones: sube la tarjeta una sola vez para muchos clientes", async () => {
  const pedir = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ id: "media-redes" }))
    .mockImplementation(async () => Response.json({ messages: [{ id: "wamid.redes" }] }));
  vi.stubGlobal("fetch", pedir);
  const canal = new CanalWhatsappCloud({ token: TOKEN, versionApi: "v25.0" });
  const tarjeta = new Uint8Array([1, 2, 3]);
  const mensaje = (nombre: string) => ({
    tipo: "plantilla" as const, nombre: "redes_mes", idioma: "es", parametros: [nombre, "Filo Barber"], imagen: tarjeta,
    botones: [{ tipo: "url" as const, sufijo: "filo/redes" }, { tipo: "url" as const, sufijo: "filo" }, { tipo: "respuesta" as const, id: "redes-baja" }],
  });

  await canal.enviar(PHONE_NUMBER_ID, `+${TELEFONO}`, mensaje("Juan"));
  await canal.enviar(PHONE_NUMBER_ID, "+59170000001", mensaje("Ana"));

  const urls = pedir.mock.calls.map(([url]) => String(url));
  expect(urls.filter((u) => u.endsWith("/media"))).toHaveLength(1);
  expect(JSON.parse(String(pedir.mock.calls[1]![1]?.body)).template).toEqual({
    name: "redes_mes", language: { code: "es" },
    components: [
      { type: "header", parameters: [{ type: "image", image: { id: "media-redes" } }] },
      { type: "body", parameters: [{ type: "text", text: "Juan" }, { type: "text", text: "Filo Barber" }] },
      { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: "filo/redes" }] },
      { type: "button", sub_type: "url", index: "1", parameters: [{ type: "text", text: "filo" }] },
      { type: "button", sub_type: "quick_reply", index: "2", parameters: [{ type: "payload", payload: "redes-baja" }] },
    ],
  });
});

it.each([[401, 190, 463], [429, 130429, null], [503, 2, null]])(
  "propaga HTTP %i y los códigos de Meta sin incluir el texto privado en el error",
  async (status, code, subcodigo) => {
    const textoPrivado = "dato privado devuelto por el proveedor";
    const pedir = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      error: { code, error_subcode: subcodigo, message: textoPrivado },
    }, { status }));
    vi.stubGlobal("fetch", pedir);
    const canal = new CanalWhatsappCloud({ token: TOKEN, versionApi: "v25.0" });
    const envio = canal.enviar(PHONE_NUMBER_ID, `+${TELEFONO}`, { tipo: "texto", texto: "Hola" });

    await expect(envio).rejects.toBeInstanceOf(ErrorWhatsapp);
    await expect(envio).rejects.toMatchObject({ estadoHttp: status, codigoMeta: code, subcodigoMeta: subcodigo });
    await expect(envio).rejects.not.toThrow(textoPrivado);
    expect(pedir).toHaveBeenCalledTimes(1);
  },
);
