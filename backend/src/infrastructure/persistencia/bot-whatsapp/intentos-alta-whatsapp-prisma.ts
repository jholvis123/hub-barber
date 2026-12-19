import { createHash, randomBytes } from "node:crypto";
import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { AmbitoAltaWhatsapp, IntentosAltaWhatsapp } from "../../../application/bot-whatsapp/puertos/alta-whatsapp.js";
import type { BaseDatos } from "../prisma.js";

const hash = (valor: string) => createHash("sha256").update(valor).digest("hex");

export class IntentosAltaWhatsappPrisma implements IntentosAltaWhatsapp {
  constructor(private readonly db: BaseDatos) {}

  async iniciar(ambito: AmbitoAltaWhatsapp, ahora: Date) {
    const estado = randomBytes(32).toString("base64url");
    await this.db.$transaction(async (tx) => {
      const llave = `alta-meta:${ambito.sesionId}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`;
      const repo = tx.intentoConexionWhatsapp;
      await repo.deleteMany({ where: { expiraEn: { lt: new Date(ahora.getTime() - 86_400_000) } } });
      const expiraEn = new Date(ahora.getTime() + 30 * 60_000);
      if (await repo.count({ where: { ...ambito, expiraEn: { gt: ahora } } }) >= 10) {
        throw new ErrorReglaNegocio("Hay demasiados intentos recientes. Espera antes de volver a conectar.");
      }
      await repo.create({ data: { ...ambito, estadoHash: hash(estado), expiraEn } });
    });
    return estado;
  }

  async consumir(ambito: AmbitoAltaWhatsapp, estado: string, codigo: string, ahora: Date) {
    try {
      const { count } = await this.db.intentoConexionWhatsapp.updateMany({
        where: { ...ambito, estadoHash: hash(estado), expiraEn: { gt: ahora }, codigoHash: null },
        data: { codigoHash: hash(codigo) },
      });
      return count === 1;
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") return false;
      throw error;
    }
  }
}
