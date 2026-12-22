import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";

/** Envía mensajes por WhatsApp. */
export interface CanalWhatsapp {
  /** Lanza si WhatsApp rechaza el envío. */
  enviar(phoneNumberId: string, para: string, mensaje: MensajeSaliente, barberiaId?: string): Promise<{ waMessageId: string | null }>;
  /** Descarga una foto que mandó el cliente; null si no existe, pesa demasiado o no es una imagen. */
  descargar?(phoneNumberId: string, mediaId: string, barberiaId?: string): Promise<{ datos: Uint8Array; tipo: string } | null>;
}
