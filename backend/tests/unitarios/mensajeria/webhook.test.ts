import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { firmaWebhookValida } from "../../../src/modulos/mensajeria/infraestructura/whatsapp/firma-webhook.js";
import { esquemaWebhook } from "../../../src/modulos/mensajeria/presentacion/esquemas/webhook.esquemas.js";
import { mensajesDesdeWebhook } from "../../../src/modulos/mensajeria/presentacion/mapeadores/webhook.mapeador.js";

function webhook(mensajes: object[], field = "messages") {
  return esquemaWebhook.parse({
    object: "whatsapp_business_account",
    entry: [{ id: "x", changes: [{ field, value: {
      messaging_product: "whatsapp",
      metadata: { display_phone_number: "59170000000", phone_number_id: "PNID" },
      contacts: [{ wa_id: "59171234567", profile: { name: "Andrés" } }],
      messages: mensajes,
    } }] }],
  });
}

describe("webhook de Meta", () => {
  it("convierte un texto en mensaje del dominio", () => {
    const [m] = mensajesDesdeWebhook(webhook([{ id: "wamid.1", from: "59171234567", timestamp: "1781200000", type: "text", text: { body: "hola" } }]));
    expect(m).toMatchObject({ waMessageId: "wamid.1", phoneNumberId: "PNID", telefono: "+59171234567", nombrePerfil: "Andrés", tipo: "texto", texto: "hola", botonId: null });
    expect(m!.recibidoEn.toISOString()).toBe(new Date(1781200000 * 1000).toISOString());
  });

  it("reconoce botones de respuesta y de plantillas", () => {
    const mensajes = mensajesDesdeWebhook(webhook([
      { id: "a", from: "59171234567", timestamp: "1", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "confirmar:x", title: "Confirmar" } } },
      { id: "b", from: "59171234567", timestamp: "1", type: "button", button: { payload: "cancelar:y", text: "Cancelar" } },
      { id: "c", from: "59171234567", timestamp: "1", type: "image", image: { id: "img" } },
    ]));
    expect(mensajes.map((m) => [m.tipo, m.botonId])).toEqual([["boton", "confirmar:x"], ["boton", "cancelar:y"], ["otro", null]]);
  });

  it("ignora cambios que no son mensajes (ej. avisos de leído)", () => {
    expect(mensajesDesdeWebhook(webhook([], "statuses"))).toEqual([]);
  });

  it("solo acepta la firma calculada con el App Secret sobre los bytes exactos", () => {
    const cuerpo = Buffer.from('{"object":"whatsapp_business_account"}');
    const firma = "sha256=" + createHmac("sha256", "secreto").update(cuerpo).digest("hex");
    expect(firmaWebhookValida(cuerpo, firma, "secreto")).toBe(true);
    expect(firmaWebhookValida(cuerpo, firma, "otro")).toBe(false);
    expect(firmaWebhookValida(Buffer.from('{"object":"x"}'), firma, "secreto")).toBe(false);
    expect(firmaWebhookValida(cuerpo, undefined, "secreto")).toBe(false);
    expect(firmaWebhookValida(cuerpo, "sha256=abc", "secreto")).toBe(false);
  });
});
