import type { ClaveConversacion, ConversacionesWhatsapp, EstadoConversacion, RespuestaConversacion } from "../../../application/bot-whatsapp/puertos/conversaciones-whatsapp.js";
import type { BaseDatos } from "../prisma.js";

const VIGENCIA_MS = 30 * 60_000;

export class ConversacionesWhatsappPrisma implements ConversacionesWhatsapp {
  constructor(private readonly db: BaseDatos) {}

  procesar(clave: ClaveConversacion, ahora: Date, decidir: (estado: EstadoConversacion) => Promise<RespuestaConversacion>) {
    return this.db.$transaction(async (tx) => {
      const bloqueo = JSON.stringify([clave.barberiaId, clave.canal, clave.interlocutor]);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${bloqueo}, 0))`;
      const where = { barberiaId_canal_interlocutor: clave };
      const fila = await tx.conversacionWhatsapp.findUnique({ where });
      const previo: EstadoConversacion = fila && ahora.getTime() - fila.actualizadoEn.getTime() < VIGENCIA_MS
        ? fila.estado as unknown as EstadoConversacion : { paso: "menu" };
      const respuesta = await decidir(previo);
      const datos = {
        estado: { ...respuesta.estado, opciones: respuesta.estado.opciones?.map(({ id, texto }) => ({ id, texto })) ?? [] },
        actualizadoEn: ahora,
      };
      await tx.conversacionWhatsapp.upsert({ where, create: { ...clave, ...datos }, update: datos });
      return respuesta;
    }, { timeout: 15_000 });
  }
}
