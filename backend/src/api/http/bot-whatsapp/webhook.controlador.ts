import type { FastifyReply, FastifyRequest } from "fastify";
import type { AtenderMensajeEntrante } from "../../../application/bot-whatsapp/casos/atender-mensaje-entrante.js";
import { esquemaHistorialRechazado, esquemaVerificacion, esquemaWebhook } from "./webhook.esquemas.js";
import { actividadDesdeWebhook, mensajesDesdeWebhook, revocacionesDesdeWebhook, sincronizacionDesdeWebhook } from "./webhook.mapeador.js";
import type { AtencionWhatsapp } from "../../../application/bot-whatsapp/casos/atencion-whatsapp.js";
import { leerCuerpoCrudo } from "./cuerpo-crudo.js";
import type { SincronizarCoexistencia } from "../../../application/bot-whatsapp/casos/sincronizar-coexistencia.js";
import type { MedicionChat } from "../../../application/bot-whatsapp/puertos/medicion-chat.js";

export interface OpcionesWebhook {
  /** Texto que se pone en Meta al registrar el webhook (WHATSAPP_TOKEN_VERIFICACION). */
  tokenVerificacion: string;
  /** Comprueba la firma de Meta. null = no se verifica (solo permitido fuera de producción). */
  verificarFirma: ((cuerpoCrudo: Buffer, cabecera: string | undefined) => boolean) | null;
  appId?: string;
  revocarCuenta?: (cuenta: string, fecha: Date) => Promise<void>;
  cicloCoexistencia?: (cuenta: string, fecha: Date, evento: "suspender" | "reconectar") => Promise<void>;
  atencion?: AtencionWhatsapp;
  sincronizacion?: SincronizarCoexistencia | null;
  medicion?: Pick<MedicionChat, "trazar">;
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

  /** Mensajes de clientes. */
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
      const negativa = verificarFirma && this.opciones.sincronizacion && esquemaHistorialRechazado.safeParse(peticion.body);
      if (negativa && negativa.success) {
        await this.opciones.sincronizacion?.rechazarHistorial(negativa.data.metadata.phone_number_id);
        return respuesta.send({ ok: true });
      }
      peticion.log.warn({ problemas: cuerpo.error.issues.length }, "Webhook de WhatsApp con formato inesperado");
      return respuesta.send({ ok: true });
    }

    const listos = performance.now();
    const recepcion = respuesta.elapsedTime;
    if (verificarFirma && this.opciones.appId && this.opciones.revocarCuenta) {
      for (const { cuenta, fecha, accion } of revocacionesDesdeWebhook(cuerpo.data, this.opciones.appId)) {
        if (accion === "revocar") await this.opciones.revocarCuenta(cuenta, fecha);
        else await this.opciones.cicloCoexistencia?.(cuenta, fecha, accion);
      }
    }
    if (verificarFirma && this.opciones.atencion) {
      const actividad = actividadDesdeWebhook(cuerpo.data);
      // Da prioridad al control humano si Meta entrega el eco y un mensaje de cliente en el mismo lote.
      for (const eco of actividad.ecos) await this.opciones.atencion.eco(eco);
      for (const estado of actividad.entregas) await this.opciones.atencion.entrega(estado);
    }
    for (const mensaje of mensajesDesdeWebhook(cuerpo.data).sort((a, b) => +a.recibidoEn - +b.recibidoEn)) {
      try {
        const ejecutar = () => this.atender.ejecutar(mensaje);
        const resultado = await (this.opciones.medicion
          ? this.opciones.medicion.trazar(recepcion, performance.now() - listos, ejecutar) : ejecutar());
        peticion.log.info({ waMessageId: mensaje.waMessageId, resultado }, "Mensaje de WhatsApp atendido");
      } catch (error) {
        peticion.log.error({ err: error, waMessageId: mensaje.waMessageId }, "No se pudo atender el mensaje de WhatsApp");
      }
    }
    if (verificarFirma && this.opciones.sincronizacion) {
      for (const evento of sincronizacionDesdeWebhook(cuerpo.data)) await this.opciones.sincronizacion.recibir(evento);
    }
    return respuesta.send({ ok: true });
  };
}
