import type { BaseDatos } from "../prisma.js";
import type { RegistroMensajes } from "../../../application/bot-whatsapp/puertos/registro-mensajes.js";
import type { MensajeEntrante } from "../../../application/bot-whatsapp/mensajes/mensaje-entrante.js";
import type { MensajeSaliente } from "../../../application/bot-whatsapp/mensajes/mensaje-saliente.js";

export class RegistroMensajesPrisma implements RegistroMensajes {
  constructor(private readonly db: BaseDatos) {}

  async registrarEntrante(barberiaId: string, m: MensajeEntrante): Promise<boolean> {
    // waMessageId es único: si Meta reenvía el mismo webhook, no se inserta de nuevo.
    const { count } = await this.db.mensajeWhatsapp.createMany({
      data: [
        {
          barberiaId,
          direccion: "ENTRANTE",
          waMessageId: m.waMessageId,
          phoneNumberId: m.phoneNumberId,
          telefono: m.telefono,
          tipo: m.tipo,
          contenido: { texto: m.texto, botonId: m.botonId, nombrePerfil: m.nombrePerfil },
        },
      ],
      skipDuplicates: true,
    });
    return count === 1;
  }

  async registrarSaliente(barberiaId: string, telefono: string, waMessageId: string | null, m: MensajeSaliente, phoneNumberId?: string): Promise<void> {
    // La imagen no se guarda en la base (pesa); solo se anota que la hubo.
    const resumen = m.tipo === "botones" ? { ...m, imagen: m.imagen ? "png" : null } : m;
    // Copia JSON pura (sin undefined ni tipos especiales), como la espera la columna jsonb.
    const contenido = JSON.parse(JSON.stringify(resumen)) as Record<string, string>;
    await this.db.mensajeWhatsapp.create({
      data: { barberiaId, direccion: "SALIENTE", waMessageId, phoneNumberId, telefono, tipo: m.tipo, contenido },
    });
  }

  async ultimoEntrante(barberiaId: string, telefono: string, phoneNumberId?: string): Promise<Date | null> {
    const fila = await this.db.mensajeWhatsapp.findFirst({
      where: { barberiaId, telefono, phoneNumberId, direccion: "ENTRANTE" },
      orderBy: { creadoEn: "desc" },
      select: { creadoEn: true },
    });
    return fila?.creadoEn ?? null;
  }
}
