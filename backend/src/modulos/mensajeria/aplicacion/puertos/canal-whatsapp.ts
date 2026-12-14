import type { MensajeSaliente } from "../../dominio/objetos-valor/mensaje-saliente.js";

/** Envía mensajes por WhatsApp. En desarrollo puede ser un canal falso que solo los muestra. */
export interface CanalWhatsapp {
  /**
   * @param phoneNumberId número de la barbería que envía (id de Meta).
   * @param para teléfono del cliente en E.164.
   * Lanza si WhatsApp rechaza el envío.
   */
  enviar(phoneNumberId: string, para: string, mensaje: MensajeSaliente): Promise<{ waMessageId: string | null }>;
}
