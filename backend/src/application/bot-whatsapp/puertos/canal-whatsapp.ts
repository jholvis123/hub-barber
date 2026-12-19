import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";

/** Envía mensajes por WhatsApp. */
export interface CanalWhatsapp {
  /** Lanza si WhatsApp rechaza el envío. */
  enviar(phoneNumberId: string, para: string, mensaje: MensajeSaliente, barberiaId?: string): Promise<{ waMessageId: string | null }>;
}
