/** Mensajes que el sistema sabe enviar. Cada canal (Meta, consola) decide cómo transmitirlos. */
export interface BotonRespuesta {
  id: string;
  /** WhatsApp corta en 20 caracteres. */
  titulo: string;
}

export type MensajeSaliente =
  | { tipo: "texto"; texto: string }
  /** Texto con un botón que abre una URL (ej. "Reservar cita"). */
  | { tipo: "enlace"; cuerpo: string; textoBoton: string; url: string; pie?: string }
  /** Texto con hasta 3 botones de respuesta y, opcional, una imagen arriba. */
  | { tipo: "botones"; cuerpo: string; botones: BotonRespuesta[]; imagen?: Uint8Array; pie?: string }
  /** Plantilla aprobada por Meta: la única forma de escribir a alguien pasadas 24 h de su último mensaje. */
  | { tipo: "plantilla"; nombre: string; idioma: string; parametros: string[] };
