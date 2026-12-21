import { createHash, randomBytes } from "node:crypto";
import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { AmbitoAltaWhatsapp, AutorizacionWhatsapp, IntentosAltaWhatsapp } from "../../../application/bot-whatsapp/puertos/alta-whatsapp.js";
import type { BaseDatos } from "../prisma.js";
import type { CifradoTokenWhatsapp } from "./cifrado-token-whatsapp.js";

const hash = (valor: string) => createHash("sha256").update(valor).digest("hex");

export class IntentosAltaWhatsappPrisma implements IntentosAltaWhatsapp {
  constructor(private readonly db: BaseDatos, private readonly cifrado?: CifradoTokenWhatsapp) {}

  async iniciar(ambito: AmbitoAltaWhatsapp, ahora: Date) {
    const estado = randomBytes(32).toString("base64url");
    await this.db.$transaction(async (tx) => {
      const llave = `alta-meta:${ambito.barberiaId}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`;
      const repo = tx.intentoConexionWhatsapp;
      await repo.deleteMany({ where: { expiraEn: { lt: new Date(ahora.getTime() - 86_400_000) } } });
      await repo.updateMany({ where: { expiraEn: { lte: ahora }, autorizacionCifrada: { not: null } }, data: { autorizacionCifrada: null } });
      const expiraEn = new Date(ahora.getTime() + 30 * 60_000);
      if (await repo.count({ where: { barberiaId: ambito.barberiaId, creadoEn: { gt: new Date(ahora.getTime() - 30 * 60_000) } } }) >= 10) {
        throw new ErrorReglaNegocio("Hay demasiados intentos recientes. Espera antes de volver a conectar.");
      }
      await repo.create({ data: { ...ambito, estadoHash: hash(estado), expiraEn, creadoEn: ahora } });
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

  async guardar(ambito: AmbitoAltaWhatsapp, estado: string, datos: AutorizacionWhatsapp, ahora: Date) {
    if (!this.cifrado) throw new ErrorReglaNegocio("El cifrado de credenciales de Meta no está configurado.");
    const estadoHash = hash(estado);
    const { count } = await this.db.intentoConexionWhatsapp.updateMany({
      where: { ...ambito, estadoHash, expiraEn: { gt: ahora }, codigoHash: { not: null }, autorizacionCifrada: null },
      data: { autorizacionCifrada: this.cifrado.cifrar(JSON.stringify(datos), this.ambitoCifrado(ambito, estadoHash)) },
    });
    return !!count;
  }

  async conAutorizacion<T>(ambito: AmbitoAltaWhatsapp, estado: string, ahora: Date, ejecutar: (datos: AutorizacionWhatsapp) => Promise<T>) {
    const estadoHash = hash(estado);
    const repo = this.db.intentoConexionWhatsapp;
    const procesamientoHasta = new Date(ahora.getTime() + 90_000);
    const donde = { ...ambito, estadoHash };
    const tomado = await repo.updateMany({
      where: { ...donde, expiraEn: { gt: ahora }, autorizacionCifrada: { not: null }, activaciones: { lt: 6 },
        OR: [{ procesamientoHasta: null }, { procesamientoHasta: { lte: ahora } }] },
      data: { procesamientoHasta, activaciones: { increment: 1 } },
    });
    if (!tomado.count || !this.cifrado) throw new ErrorReglaNegocio("El intento está ocupado, venció o agotó sus reintentos. Si no hay una comprobación en curso, abre de nuevo Meta.");
    try {
      const fila = await repo.findUniqueOrThrow({ where: { estadoHash } });
      const datos = JSON.parse(this.cifrado.descifrar(fila.autorizacionCifrada!, this.ambitoCifrado(ambito, estadoHash))) as
        Omit<AutorizacionWhatsapp, "expiraEn" | "coexistenciaAceptadaEn"> & { expiraEn: string | null; coexistenciaAceptadaEn?: string | null };
      return await ejecutar({ ...datos, expiraEn: datos.expiraEn ? new Date(datos.expiraEn) : null,
        coexistenciaAceptadaEn: datos.coexistenciaAceptadaEn ? new Date(datos.coexistenciaAceptadaEn) : null });
    } finally {
      await repo.updateMany({ where: { ...donde, procesamientoHasta }, data: { procesamientoHasta: null } });
    }
  }

  async cerrar(ambito: AmbitoAltaWhatsapp, estado: string, ahora: Date, procesando = false) {
    await this.db.intentoConexionWhatsapp.updateMany({
      where: { ...ambito, estadoHash: hash(estado), expiraEn: { gt: ahora },
        ...(!procesando && { OR: [{ procesamientoHasta: null }, { procesamientoHasta: { lte: ahora } }] }) },
      data: { expiraEn: ahora, autorizacionCifrada: null },
    });
  }

  private ambitoCifrado(ambito: AmbitoAltaWhatsapp, estadoHash: string) {
    return `alta-whatsapp:${ambito.barberiaId}:${ambito.sesionId}:${estadoHash}`;
  }
}
