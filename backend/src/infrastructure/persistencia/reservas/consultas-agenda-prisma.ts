import type { BaseDatos } from "../prisma.js";
import type { CitaAgendaLeida, ConsultasAgenda, FiltroAgenda } from "../../../application/reservas/puertos/consultas-agenda.js";
import { aEstadoLlegada } from "../../../domain/reservas/llegada.js";

export class ConsultasAgendaPrisma implements ConsultasAgenda {
  constructor(private readonly db: BaseDatos) {}

  async listar(f: FiltroAgenda): Promise<CitaAgendaLeida[]> {
    const filas = await this.db.reserva.findMany({
      where: { barberiaId: f.barberiaId, inicio: { gte: f.desde, lt: f.hasta }, ...(f.barberoId ? { barberoId: f.barberoId } : {}) },
      orderBy: [{ inicio: "asc" }, { creadoEn: "asc" }],
      // Tope de seguridad: un mes de una barbería grande cabe de sobra.
      take: 2000,
      include: {
        barbero: { select: { id: true, nombre: true } },
        servicio: { select: { id: true, nombre: true } },
        cliente: { select: { id: true, nombre: true, telefono: true } },
        cobro: {
          select: {
            cobradoCentavos: true,
            descuentoCentavos: true,
            comisionCentavos: true,
            metodo: true,
            barbero: { select: { id: true, nombre: true } },
            devoluciones: { select: { montoCentavos: true } },
          },
        },
        adelanto: { select: { estado: true, montoCentavos: true } },
      },
    });
    return filas.map((r) => ({
      id: r.id,
      inicio: r.inicio,
      fin: r.fin,
      estado: r.estado,
      precioCentavos: r.precioCentavos,
      notas: r.notas,
      llegada: aEstadoLlegada(r.llegada),
      llegadaEn: r.llegadaEn,
      creadoEn: r.creadoEn,
      barbero: r.barbero,
      servicio: r.servicio,
      cliente: r.cliente,
      cobro: r.cobro
        ? {
            cobradoCentavos: r.cobro.cobradoCentavos,
            descuentoCentavos: r.cobro.descuentoCentavos,
            comisionCentavos: r.cobro.comisionCentavos,
            metodo: r.cobro.metodo === "QR" ? "QR" : "EFECTIVO",
            devueltoCentavos: r.cobro.devoluciones.reduce((total, d) => total + d.montoCentavos, 0),
            atendio: r.cobro.barbero,
          }
        : null,
      adelanto: r.adelanto,
    }));
  }

  async barberia(barberiaId: string): Promise<{ moneda: string; zonaHoraria: string } | null> {
    return this.db.barberia.findUnique({ where: { id: barberiaId }, select: { moneda: true, zonaHoraria: true } });
  }
}
