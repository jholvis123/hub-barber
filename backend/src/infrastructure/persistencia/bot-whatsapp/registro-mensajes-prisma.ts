import type { BaseDatos } from "../prisma.js";
import type { RegistroMensajes } from "../../../application/bot-whatsapp/puertos/registro-mensajes.js";
import type { ClaveAtencion } from "../../../application/bot-whatsapp/puertos/atencion-whatsapp.js";
import type { MensajeEntrante } from "../../../application/bot-whatsapp/mensajes/mensaje-entrante.js";
import { esImagenAlmacen, type MensajeSaliente } from "../../../application/bot-whatsapp/mensajes/mensaje-saliente.js";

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
          origenAtencion: "cliente",
          eventoEn: Number.isFinite(+m.recibidoEn) ? m.recibidoEn : null,
          contenido: { texto: m.texto, botonId: m.botonId, nombrePerfil: m.nombrePerfil },
        },
      ],
      skipDuplicates: true,
    });
    return count === 1;
  }

  async registrarSaliente(barberiaId: string, telefono: string, waMessageId: string | null, m: MensajeSaliente,
    phoneNumberId?: string, estadoEnvio?: "failed" | "sin-confirmar"): Promise<void> {
    // La imagen no se guarda en la base (pesa); solo se anota que la hubo.
    const imagen = "imagen" in m ? m.imagen : undefined;
    const resumen = imagen ? { ...m, imagen: esImagenAlmacen(imagen) ? { clave: imagen.clave } : "png" } : m;
    // Copia JSON pura (sin undefined ni tipos especiales), como la espera la columna jsonb.
    const contenido = JSON.parse(JSON.stringify(resumen)) as Record<string, string>;
    await this.db.$transaction(async (tx) => {
      const registrado = await tx.mensajeWhatsapp.create({
        data: { barberiaId, direccion: "SALIENTE", waMessageId, phoneNumberId, telefono, tipo: m.tipo, contenido,
          origenAtencion: "automatico", estadoEnvio: estadoEnvio ?? (waMessageId ? "aceptado" : "sin-confirmar") },
      });
      if (!phoneNumberId) return;
      const clave = { barberiaId, phoneNumberId, destinatario: telefono };
      await tx.hiloWhatsapp.createMany({ data: { ...clave, actividadEn: registrado.creadoEn }, skipDuplicates: true });
      await tx.hiloWhatsapp.updateMany({ where: { ...clave, actividadEn: { lt: registrado.creadoEn } },
        data: { actividadEn: registrado.creadoEn } });
    });
  }

  async ultimoEntrante(barberiaId: string, telefono: string, phoneNumberId?: string): Promise<Date | null> {
    const fila = await this.db.mensajeWhatsapp.findFirst({
      where: { barberiaId, telefono, phoneNumberId, direccion: "ENTRANTE",
        OR: [{ origenAtencion: null }, { origenAtencion: { not: "historial" } }] },
      orderBy: [{ eventoEn: { sort: "desc", nulls: "last" } }, { creadoEn: "desc" }],
      select: { creadoEn: true, eventoEn: true },
    });
    return fila?.eventoEn ?? fila?.creadoEn ?? null;
  }

  async botonesEnviados({ barberiaId, phoneNumberId, destinatario }: ClaveAtencion, desde: Date, hasta: Date, avisoId?: string): Promise<string[]> {
    const fila = await this.db.mensajeWhatsapp.findFirst({
      where: { barberiaId, phoneNumberId, telefono: destinatario, direccion: "SALIENTE",
        creadoEn: { gte: desde, lte: hasta }, waMessageId: avisoId ?? { not: null }, estadoEnvio: { in: ["aceptado", "sent", "delivered", "read"] } },
      orderBy: [{ creadoEn: "desc" }, { id: "desc" }],
      select: { contenido: true, tipo: true, origenAtencion: true },
    });
    if ((fila?.tipo !== "botones" && fila?.tipo !== "lista") || fila.origenAtencion !== "automatico") return [];
    // De una lista cuentan sus filas: cada una es una opción que se puede tocar.
    const contenido = fila.contenido as { botones?: { id?: unknown }[]; secciones?: { filas?: { id?: unknown }[] }[] } | null;
    const opciones = fila.tipo === "lista"
      ? (Array.isArray(contenido?.secciones) ? contenido.secciones.flatMap((s) => Array.isArray(s?.filas) ? s.filas : []) : [])
      : Array.isArray(contenido?.botones) ? contenido.botones : [];
    return opciones.flatMap((b) => typeof b?.id === "string" ? [b.id] : []);
  }
}
