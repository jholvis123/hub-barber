import type { FastifyInstance } from "fastify";
import { guardarCuerpoCrudo } from "../controladores/cuerpo-crudo.js";
import type { WebhookControlador } from "../controladores/webhook.controlador.js";

/**
 * Registrar dentro de su propio plugin (servidor.register): el lector de JSON que guarda los bytes
 * originales solo debe aplicarse a estas rutas.
 */
export async function registrarRutasWhatsapp(servidor: FastifyInstance, controlador: WebhookControlador): Promise<void> {
  servidor.removeContentTypeParser("application/json");
  servidor.addContentTypeParser("application/json", { parseAs: "buffer", bodyLimit: 1024 * 1024 }, (peticion, cuerpo, listo) => {
    const bytes = cuerpo as Buffer;
    guardarCuerpoCrudo(peticion, bytes);
    try {
      listo(null, JSON.parse(bytes.toString("utf8")));
    } catch {
      listo(Object.assign(new Error("JSON inválido"), { statusCode: 400 }), undefined);
    }
  });

  servidor.get("/whatsapp/webhook", controlador.verificar);
  servidor.post("/whatsapp/webhook", controlador.recibir);
}
