import type { FastifyReply, FastifyRequest } from "fastify";
import type { AtenderMensajeEntrante } from "../../aplicacion/casos-uso/atender-mensaje-entrante.js";
import { esquemaVerificacion, esquemaWebhook } from "../esquemas/webhook.esquemas.js";
import { mensajesDesdeWebhook } from "../mapeadores/webhook.mapeador.js";
import { leerCuerpoCrudo } from "./cuerpo-crudo.js";

export interface OpcionesWebhook {
  /** Texto que se pone en Meta al registrar el webhook (WHATSAPP_TOKEN_VERIFICACION). */
  tokenVerificacion: string;
  /** Comprueba la firma de Meta. null = no se verifica (solo permitido fuera de producción). */
  verificarFirma: ((cuerpoCrudo: Buffer, cabecera: string | undefined) => boolean) | null;
}

export class WebhookControlador {
  constructor(
    private readonly atender: AtenderMensajeEntrante,
    private readonly opciones: OpcionesWebhook,
  ) {}

  /** Meta llama a este GET una vez, al registrar el webhook, para comprobar que es nuestro. */
  verificar = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const consulta = esquemaVerificacion.safeParse(peticion.query);
    const valido =
      consulta.success &&
      consulta.data["hub.mode"] === "subscribe" &&
      this.opciones.tokenVerificacion !== "" &&
      consulta.data["hub.verify_token"] === this.opciones.tokenVerificacion;
    if (!valido) {
      return respuesta.status(403).send({ error: { codigo: "NO_AUTORIZADO", mensaje: "Token de verificación inválido" } });
    }
    return respuesta.type("text/plain").send(consulta.data["hub.challenge"]);
  };

  /** Mensajes de clientes. Se responde 200 siempre que la firma sea válida, para que Meta no reintente. */
  recibir = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const { verificarFirma } = this.opciones;
    if (verificarFirma) {
      const crudo = leerCuerpoCrudo(peticion);
      const cabecera = peticion.headers["x-hub-signature-256"];
      if (!crudo || !verificarFirma(crudo, typeof cabecera === "string" ? cabecera : undefined)) {
        peticion.log.warn("Webhook de WhatsApp con firma inválida");
        return respuesta.status(401).send({ error: { codigo: "FIRMA_INVALIDA", mensaje: "Firma inválida" } });
      }
    }

    const cuerpo = esquemaWebhook.safeParse(peticion.body);
    if (!cuerpo.success) {
      peticion.log.warn({ problemas: cuerpo.error.issues }, "Webhook de WhatsApp con formato inesperado");
      return respuesta.send({ ok: true });
    }

    for (const mensaje of mensajesDesdeWebhook(cuerpo.data)) {
      try {
        const resultado = await this.atender.ejecutar(mensaje);
        peticion.log.info({ waMessageId: mensaje.waMessageId, resultado }, "Mensaje de WhatsApp atendido");
      } catch (error) {
        peticion.log.error({ err: error, waMessageId: mensaje.waMessageId }, "No se pudo atender el mensaje de WhatsApp");
      }
    }
    return respuesta.send({ ok: true });
  };
}
