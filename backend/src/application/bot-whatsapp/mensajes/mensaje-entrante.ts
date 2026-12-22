/** Mensaje que un cliente envió al número de WhatsApp de una barbería, ya normalizado. */
export interface MensajeEntrante {
  waMessageId: string;
  /** Número de WhatsApp de la barbería que recibió el mensaje (id de Meta). */
  phoneNumberId: string;
  messagingAccountId?: string;
  bsuid?: string;
  /** E.164 si Meta suministró el teléfono; BSUID si lo omitió. */
  telefono: string;
  /** Nombre de perfil de WhatsApp del cliente, si lo compartió. */
  nombrePerfil: string | null;
  tipo: "texto" | "boton" | "audio" | "otro";
  audioId?: string;
  texto: string | null;
  /** Id del botón tocado (ej. "confirmar:<reservaId>"). */
  botonId: string | null;
  recibidoEn: Date;
  /** Qué mandó, si no es texto ni botón: un audio, una foto u otra cosa (sticker, ubicación, video…). */
  noTexto?: "audio" | "imagen" | "otro";
  /** Id de Meta de la foto, para descargarla. */
  mediaId?: string;
  /** Id de Meta del mensaje que cita (el usuario respondió a ese mensaje). */
  citaId?: string;
}
