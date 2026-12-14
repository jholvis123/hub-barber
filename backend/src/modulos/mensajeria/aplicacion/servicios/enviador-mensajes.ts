import type { MensajeSaliente } from "../../dominio/objetos-valor/mensaje-saliente.js";
import type { CanalWhatsapp } from "../puertos/canal-whatsapp.js";
import type { BarberiaMensajeria } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";

/** Envía y deja constancia en el historial. Devuelve false si la barbería no tiene WhatsApp conectado. */
export class EnviadorMensajes {
  constructor(
    private readonly canal: CanalWhatsapp,
    private readonly registro: RegistroMensajes,
  ) {}

  async enviar(barberia: BarberiaMensajeria, telefono: string, mensaje: MensajeSaliente): Promise<boolean> {
    if (!barberia.phoneNumberId) return false;
    const { waMessageId } = await this.canal.enviar(barberia.phoneNumberId, telefono, mensaje);
    await this.registro.registrarSaliente(barberia.id, telefono, waMessageId, mensaje);
    return true;
  }
}
