import type { MensajeEntrante } from "../../dominio/objetos-valor/mensaje-entrante.js";
import type { MensajeSaliente } from "../../dominio/objetos-valor/mensaje-saliente.js";

/** Historial de mensajes por barbería: evita procesar dos veces y sabe cuándo escribió cada cliente. */
export interface RegistroMensajes {
  /** Devuelve false si ese mensaje ya se había registrado (Meta reenvía webhooks). */
  registrarEntrante(barberiaId: string, mensaje: MensajeEntrante): Promise<boolean>;
  registrarSaliente(barberiaId: string, telefono: string, waMessageId: string | null, mensaje: MensajeSaliente): Promise<void>;
  /** Cuándo fue el último mensaje que este cliente envió a la barbería (null si nunca escribió). */
  ultimoEntrante(barberiaId: string, telefono: string): Promise<Date | null>;
}
