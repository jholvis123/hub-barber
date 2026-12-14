import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Logger } from "pino";
import type { CanalWhatsapp } from "../../aplicacion/puertos/canal-whatsapp.js";
import type { MensajeSaliente } from "../../dominio/objetos-valor/mensaje-saliente.js";

/**
 * Canal de desarrollo: no envía nada. Muestra cada mensaje en el log y guarda las imágenes
 * en una carpeta, para probar todo el flujo sin una cuenta de Meta.
 */
export class CanalWhatsappConsola implements CanalWhatsapp {
  constructor(
    private readonly logger: Logger,
    private readonly carpetaImagenes: string,
  ) {}

  async enviar(phoneNumberId: string, para: string, mensaje: MensajeSaliente): Promise<{ waMessageId: string | null }> {
    let imagen: string | undefined;
    if (mensaje.tipo === "botones" && mensaje.imagen) {
      await mkdir(this.carpetaImagenes, { recursive: true });
      imagen = join(this.carpetaImagenes, `${new Date().toISOString().replace(/[:.]/g, "-")}_${para.replace("+", "")}.png`);
      await writeFile(imagen, mensaje.imagen);
    }
    const { imagen: _bytes, ...resto } = mensaje as MensajeSaliente & { imagen?: Uint8Array };
    this.logger.info({ whatsapp: { de: phoneNumberId, para, ...resto, imagen } }, "[WhatsApp simulado] mensaje enviado");
    return { waMessageId: `simulado.${randomUUID()}` };
  }
}
