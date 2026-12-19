import type { ConsumoDiaIa, ConsumoIa, LimitesIa, TurnoIa } from "../../../application/bot-whatsapp/puertos/consumo-ia.js";
import type { TokensInterpretacion } from "../../../application/bot-whatsapp/puertos/interpretador-conversacion.js";
import type { BaseDatos } from "../prisma.js";

export class ConsumoIaPrisma implements ConsumoIa {
  constructor(private readonly db: BaseDatos) {}

  reservar({ barberiaId, dia, proveedor, reservaTokens }: TurnoIa, limites: LimitesIa) {
    return this.db.$transaction(async (tx) => {
      const llave = `consumo-ia:${barberiaId}:${dia.toISOString()}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`;
      const { _sum } = await tx.consumoIaWhatsapp.aggregate({
        where: { barberiaId, dia }, _sum: { solicitudes: true, entrada: true, salida: true, reservados: true },
      });
      const tokens = (_sum.entrada ?? 0) + (_sum.salida ?? 0) + (_sum.reservados ?? 0);
      if ((_sum.solicitudes ?? 0) >= limites.solicitudes || tokens + reservaTokens > limites.tokens) return false;
      await tx.consumoIaWhatsapp.upsert({
        where: { barberiaId_dia_proveedor: { barberiaId, dia, proveedor } },
        create: { barberiaId, dia, proveedor, solicitudes: 1, reservados: reservaTokens },
        update: { solicitudes: { increment: 1 }, reservados: { increment: reservaTokens } },
      });
      return true;
    });
  }

  async cerrar({ barberiaId, dia, proveedor, reservaTokens }: TurnoIa, r: { tokens: TokensInterpretacion | null; fallo: boolean; costoMicrousd: number }) {
    await this.db.consumoIaWhatsapp.update({
      where: { barberiaId_dia_proveedor: { barberiaId, dia, proveedor } },
      data: {
        fallos: { increment: r.fallo ? 1 : 0 },
        ...(r.tokens ? {
          entrada: { increment: r.tokens.entrada }, salida: { increment: r.tokens.salida },
          reservados: { decrement: reservaTokens }, costoMicrousd: { increment: BigInt(r.costoMicrousd) },
        } : {}),
      },
    });
  }

  async consultar(barberiaId: string, dia: Date): Promise<ConsumoDiaIa[]> {
    const filas = await this.db.consumoIaWhatsapp.findMany({ where: { barberiaId, dia }, orderBy: { proveedor: "asc" } });
    return filas.flatMap<ConsumoDiaIa>(({ proveedor, solicitudes, entrada, salida, fallos, reservados, costoMicrousd }) =>
      proveedor === "deepseek" || proveedor === "openai"
        ? [{ proveedor, solicitudes, entrada, salida, fallos, reservados, costoEstimadoUsd: Number(costoMicrousd) / 1_000_000 }]
        : []);
  }
}
