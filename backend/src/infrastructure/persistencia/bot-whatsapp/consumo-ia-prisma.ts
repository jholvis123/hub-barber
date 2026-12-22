import type { ConsumoDiaIa, ConsumoIa, LimitesIa, RechazoCupoIa, ResultadoConsumoIa, TurnoIa } from "../../../application/bot-whatsapp/puertos/consumo-ia.js";
import type { BaseDatos } from "../prisma.js";
import { bloquearHiloWhatsapp } from "./bandeja-whatsapp-prisma.js";
import { contarBloqueo } from "./proteccion-chat-whatsapp-prisma.js";

export class ConsumoIaPrisma implements ConsumoIa {
  constructor(private readonly db: BaseDatos) {}

  async reservar(turno: TurnoIa, limites: LimitesIa) {
    return await this.reservarConMotivo(turno, limites) === null;
  }

  reservarConMotivo({ barberiaId, dia, proveedor, modelo = "", origen = "historico", reservaTokens, cliente }: TurnoIa, limites: LimitesIa) {
    return this.db.$transaction<RechazoCupoIa | null>(async (tx) => {
      const llave = `consumo-ia:${barberiaId}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`;
      const voz = origen === "voz";
      const ambito = { barberiaId, origen: voz ? "voz" : { not: "voz" } };
      const denegar = async (motivo: "cuota-dia" | "cuota-mes") => {
        if (!voz) await contarBloqueo(tx, barberiaId, "cuota-barberia", dia);
        return motivo;
      };
      const { _sum } = await tx.consumoIaWhatsapp.aggregate({
        where: { ...ambito, dia }, _sum: { solicitudes: true, entrada: true, salida: true, reservados: true },
      });
      const tokens = (_sum.entrada ?? 0) + (_sum.salida ?? 0) + (_sum.reservados ?? 0);
      if ((_sum.solicitudes ?? 0) >= limites.solicitudes || tokens + reservaTokens > limites.tokens) return denegar("cuota-dia");
      if (limites.mes) {
        const inicio = new Date(Date.UTC(dia.getUTCFullYear(), dia.getUTCMonth(), 1));
        const { _sum: mes } = await tx.consumoIaWhatsapp.aggregate({
          where: { ...ambito, dia: { gte: inicio, lte: dia } }, _sum: { solicitudes: true, entrada: true, salida: true, reservados: true },
        });
        const tokensMes = (mes.entrada ?? 0) + (mes.salida ?? 0) + (mes.reservados ?? 0);
        if ((mes.solicitudes ?? 0) >= limites.mes.solicitudes || tokensMes + reservaTokens > limites.mes.tokens) return denegar("cuota-mes");
      }
      if (cliente) {
        if (cliente.clave.barberiaId !== barberiaId) return "turno-no-vigente";
        await bloquearHiloWhatsapp(tx, cliente.clave);
        const hilo = await tx.hiloWhatsapp.findUnique({ where: { barberiaId_phoneNumberId_destinatario: cliente.clave } });
        if (!hilo || hilo.operacionBot !== cliente.operacion || !hilo.procesandoHasta || hilo.procesandoHasta <= new Date() ||
          hilo.pausaAbusoHasta && hilo.pausaAbusoHasta > new Date()) return "turno-no-vigente";
        const usadas = hilo.diaIa && +hilo.diaIa === +dia ? hilo.consultasIa : 0;
        if (!voz && usadas >= cliente.limite) {
          await contarBloqueo(tx, barberiaId, "cuota-cliente", dia);
          return "cuota-cliente";
        }
        if (!voz) await tx.hiloWhatsapp.update({ where: { id: hilo.id }, data: { diaIa: dia, consultasIa: usadas + 1 } });
      }
      await tx.consumoIaWhatsapp.upsert({
        where: { barberiaId_dia_proveedor_modelo_origen: { barberiaId, dia, proveedor, modelo, origen } },
        create: { barberiaId, dia, proveedor, modelo, origen, solicitudes: 1, reservados: reservaTokens },
        update: { solicitudes: { increment: 1 }, reservados: { increment: reservaTokens } },
      });
      return null;
    });
  }

  async cerrar({ barberiaId, dia, proveedor, modelo = "", origen = "historico", reservaTokens }: TurnoIa, r: ResultadoConsumoIa) {
    await this.db.consumoIaWhatsapp.update({
      where: { barberiaId_dia_proveedor_modelo_origen: { barberiaId, dia, proveedor, modelo, origen } },
      data: {
        exitos: { increment: r.fallo ? 0 : 1 },
        fallos: { increment: r.fallo ? 1 : 0 },
        ultimoError: r.error,
        ultimoErrorEn: r.error ? new Date() : undefined,
        segundosAudio: r.segundosAudio === undefined ? undefined : { increment: r.segundosAudio },
        ...(r.tokens ? {
          entrada: { increment: r.tokens.entrada }, salida: { increment: r.tokens.salida },
          reservados: { decrement: reservaTokens }, costoMicrousd: { increment: BigInt(r.costoMicrousd) },
        } : {}),
      },
    });
  }

  async porModelo(barberiaId: string, desde: Date, hasta: Date) {
    const grupos = await this.db.consumoIaWhatsapp.groupBy({ by: ["proveedor", "modelo", "origen"],
      where: { barberiaId, dia: { gte: desde, lte: hasta } }, _sum: {
        solicitudes: true, entrada: true, salida: true, reservados: true, fallos: true, exitos: true, costoMicrousd: true, segundosAudio: true,
      }, orderBy: [{ origen: "asc" }, { proveedor: "asc" }, { modelo: "asc" }] });
    return grupos.map(({ proveedor, modelo, origen, _sum }) => ({ proveedor, modelo: modelo || null, origen,
      solicitudes: _sum.solicitudes ?? 0, entrada: _sum.entrada ?? 0, salida: _sum.salida ?? 0, fallos: _sum.fallos ?? 0, exitos: _sum.exitos ?? 0,
      reservados: _sum.reservados ?? 0, costoEstimadoUsd: Number(_sum.costoMicrousd ?? 0n) / 1_000_000,
      ...(origen === "voz" && { segundosAudio: _sum.segundosAudio ?? 0 }) }));
  }

  async resumen(barberiaId: string, desde: Date, hasta: Date, voz = false) {
    const where = { barberiaId, dia: { gte: desde, lte: hasta }, origen: voz ? "voz" : { not: "voz" } };
    const [{ _sum }, ultimo] = await Promise.all([
      this.db.consumoIaWhatsapp.aggregate({ where, _sum: { solicitudes: true, entrada: true, salida: true, reservados: true, fallos: true, exitos: true, segundosAudio: true } }),
      this.db.consumoIaWhatsapp.findFirst({ where: { ...where, ultimoErrorEn: { not: null } },
        select: { ultimoError: true }, orderBy: { ultimoErrorEn: "desc" } }),
    ]);
    return {
      solicitudes: _sum.solicitudes ?? 0, entrada: _sum.entrada ?? 0, salida: _sum.salida ?? 0,
      reservados: _sum.reservados ?? 0, fallos: _sum.fallos ?? 0, exitos: _sum.exitos ?? 0, ultimoError: ultimo?.ultimoError ?? null,
      segundosAudio: _sum.segundosAudio ?? 0,
    };
  }

  async consultar(barberiaId: string, dia: Date): Promise<ConsumoDiaIa[]> {
    const filas = await this.db.consumoIaWhatsapp.groupBy({ by: ["proveedor"], where: { barberiaId, dia, modelo: "" },
      orderBy: { proveedor: "asc" }, _sum: { solicitudes: true, entrada: true, salida: true, fallos: true, reservados: true, costoMicrousd: true } });
    return filas.flatMap<ConsumoDiaIa>(({ proveedor, _sum }) =>
      proveedor === "deepseek" || proveedor === "openai"
        ? [{ proveedor, solicitudes: _sum.solicitudes ?? 0, entrada: _sum.entrada ?? 0, salida: _sum.salida ?? 0,
          fallos: _sum.fallos ?? 0, reservados: _sum.reservados ?? 0, costoEstimadoUsd: Number(_sum.costoMicrousd ?? 0n) / 1_000_000 }]
        : []);
  }
}
