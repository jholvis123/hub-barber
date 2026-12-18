import type { MensajeSaliente } from "../reglas/mensaje-saliente.js";

/** Envía mensajes por WhatsApp. */
export interface CanalWhatsapp {
  /** Lanza si WhatsApp rechaza el envío. */
  enviar(phoneNumberId: string, para: string, mensaje: MensajeSaliente): Promise<{ waMessageId: string | null }>;
}
