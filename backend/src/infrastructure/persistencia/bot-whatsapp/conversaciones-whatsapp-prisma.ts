import type { ClaveConversacion, ConversacionesWhatsapp, EstadoConversacion, RespuestaConversacion } from "../../../application/bot-whatsapp/puertos/conversaciones-whatsapp.js";
import type { BaseDatos } from "../prisma.js";

const VIGENCIA_MS = 30 * 60_000;
const BLOQUEO_MS = 60_000;

export class ConversacionesWhatsappPrisma implements ConversacionesWhatsapp {
  constructor(private readonly db: BaseDatos) {}

  async procesar(clave: ClaveConversacion, ahora: Date, decidir: (estado: EstadoConversacion) => Promise<RespuestaConversacion>) {
    const repo = this.db.conversacionWhatsapp;
    await repo.createMany({ skipDuplicates: true, data: { ...clave, actualizadoEn: ahora, estado: { paso: "menu" } } });
    const inicioBloqueo = new Date();
    const bloqueoHasta = new Date(inicioBloqueo.getTime() + BLOQUEO_MS);
    const tomado = await repo.updateMany({
      where: { ...clave, OR: [{ bloqueoHasta: null }, { bloqueoHasta: { lte: inicioBloqueo } }] }, data: { bloqueoHasta },
    });
    if (!tomado.count) return { estado: { paso: "menu" as const }, texto: "Todavía estoy respondiendo al mensaje anterior. Reintenta en unos segundos." };
    // No mantiene una conexión PostgreSQL ocupada durante la llamada externa.
    const bloqueo = { ...clave, bloqueoHasta };
    try {
      const fila = await repo.findUniqueOrThrow({ where: { barberiaId_canal_interlocutor: clave } });
      const previo: EstadoConversacion = ahora.getTime() - fila.actualizadoEn.getTime() < VIGENCIA_MS
        ? fila.estado as unknown as EstadoConversacion : { paso: "menu" };
      const respuesta = await decidir(previo);
      await repo.updateMany({ where: bloqueo, data: {
        estado: { ...respuesta.estado, memoria: { ...respuesta.estado.memoria },
          opciones: respuesta.estado.opciones?.map(({ id, texto }) => ({ id, texto })) ?? [] },
        actualizadoEn: ahora, bloqueoHasta: null,
      } });
      return respuesta;
    } catch (error) {
      await repo.updateMany({ where: bloqueo, data: { bloqueoHasta: null } });
      throw error;
    }
  }
}
