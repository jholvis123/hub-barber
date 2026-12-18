import type { MensajeSaliente } from "../reglas/mensaje-saliente.js";
import type { CanalWhatsapp } from "../contratos/canal-whatsapp.js";
import type { BarberiaMensajeria } from "../contratos/directorio-barberias.js";
import type { RegistroMensajes } from "../contratos/registro-mensajes.js";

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
