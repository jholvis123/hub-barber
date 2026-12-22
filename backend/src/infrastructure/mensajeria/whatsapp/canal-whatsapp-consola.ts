import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Logger } from "pino";
import type { CanalWhatsapp } from "../../../application/bot-whatsapp/puertos/canal-whatsapp.js";
import { esImagenAlmacen, type MensajeSaliente } from "../../../application/bot-whatsapp/mensajes/mensaje-saliente.js";

/** Canal de desarrollo: no envía nada. */
export class CanalWhatsappConsola implements CanalWhatsapp {
  constructor(
    private readonly logger: Logger,
    private readonly carpetaImagenes: string,
  ) {}

  async enviar(phoneNumberId: string, para: string, mensaje: MensajeSaliente): Promise<{ waMessageId: string | null }> {
    let imagen: string | undefined;
    const foto = "imagen" in mensaje ? mensaje.imagen : undefined;
    if (esImagenAlmacen(foto)) imagen = `almacen:${foto.clave}`;
    else if (foto) {
      await mkdir(this.carpetaImagenes, { recursive: true });
      imagen = join(this.carpetaImagenes, `${new Date().toISOString().replace(/[:.]/g, "-")}_${para.replace("+", "")}.png`);
      await writeFile(imagen, foto);
    }
    const { imagen: _bytes, ...resto } = mensaje as MensajeSaliente & { imagen?: unknown };
    this.logger.info({ whatsapp: { de: phoneNumberId, para, ...resto, imagen } }, "[WhatsApp simulado] mensaje enviado");
    return { waMessageId: `simulado.${randomUUID()}` };
  }
}
