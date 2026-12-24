import type { ConsultasDiaCaja } from "../../../application/caja/puertos/consultas-dia-caja.js";
import type { CitaDelDia, CobroDelDia, EstadoCitaDia } from "../../../domain/caja/dia-caja.js";
import type { MetodoCobro } from "../../../domain/pagos/comision.js";
import type { BaseDatos } from "../prisma.js";

export class ConsultasDiaCajaPrisma implements ConsultasDiaCaja {
  constructor(private readonly db: BaseDatos) {}

  async dia(barberiaId: string, desde: Date, hasta: Date): Promise<{ cobros: CobroDelDia[]; citas: CitaDelDia[]; adelantosRecibidosCentavos: number }> {
    const [cobros, citas, adelantos] = await Promise.all([
      this.db.cobro.findMany({
        where: { barberiaId, creadoEn: { gte: desde, lt: hasta } },
        select: {
          reservaId: true, metodo: true, cobradoCentavos: true, adelantoCentavos: true, comisionCentavos: true, cajaId: true,
          barbero: { select: { id: true, nombre: true } },
        },
      }),
      this.db.reserva.findMany({
        where: { barberiaId, inicio: { gte: desde, lt: hasta }, estado: { not: "CANCELADA" } },
        orderBy: { inicio: "asc" },
        take: 300,
        select: {
          id: true, inicio: true, estado: true, precioCentavos: true,
          cliente: { select: { nombre: true, dePaso: true } },
          servicio: { select: { nombre: true } },
          barbero: { select: { id: true, nombre: true } },
          adelanto: { select: { estado: true, montoCentavos: true } },
          cobro: { select: { cobradoCentavos: true } },
        },
      }),
      this.db.pagoAdelanto.aggregate({ where: { barberiaId, estado: "aprobado", revisadoEn: { gte: desde, lt: hasta } }, _sum: { montoCentavos: true } }),
    ]);
    return {
      cobros: cobros.map((c) => ({ ...c, metodo: c.metodo as MetodoCobro })),
      citas: citas.map((r) => ({
        reservaId: r.id, inicio: r.inicio, estado: r.estado as EstadoCitaDia, precioCentavos: r.precioCentavos,
        cliente: r.cliente.nombre, dePaso: r.cliente.dePaso, servicio: r.servicio.nombre, barbero: r.barbero,
        adelantoCentavos: r.adelanto?.estado === "aprobado" ? r.adelanto.montoCentavos : 0,
        cobradoCentavos: r.cobro?.cobradoCentavos ?? null,
      })),
      adelantosRecibidosCentavos: adelantos._sum.montoCentavos ?? 0,
    };
  }
}
