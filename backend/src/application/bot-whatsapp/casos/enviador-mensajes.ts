import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import type { CanalWhatsapp } from "../puertos/canal-whatsapp.js";
import type { BarberiaMensajeria } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";

/** Envía y deja constancia en el historial. */
export class EnviadorMensajes {
  constructor(
    private readonly canal: CanalWhatsapp,
    private readonly registro: RegistroMensajes,
  ) {}

  async enviar(barberia: BarberiaMensajeria, telefono: string, mensaje: MensajeSaliente): Promise<boolean> {
    const { phoneNumberId } = barberia;
    if (!phoneNumberId) return false;
    const { waMessageId } = await this.canal.enviar(phoneNumberId, telefono, mensaje, barberia.id).catch(async (error: unknown) => {
      const rechazado = error instanceof Error && "estadoHttp" in error && typeof error.estadoHttp === "number" && error.estadoHttp < 500;
      await this.registro.registrarSaliente(barberia.id, telefono, null, mensaje, phoneNumberId, rechazado ? "failed" : "sin-confirmar");
      throw error;
    });
    await this.registro.registrarSaliente(barberia.id, telefono, waMessageId, mensaje, phoneNumberId);
    return true;
  }
}
