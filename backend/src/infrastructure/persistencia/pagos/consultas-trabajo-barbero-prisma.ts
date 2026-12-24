import type { ConsultasTrabajoBarbero } from "../../../application/pagos/puertos/consultas-trabajo-barbero.js";
import type { BaseDatos } from "../prisma.js";

/** Tope de filas por consulta: un periodo largo de un barbero muy ocupado sigue entrando. */
const MAXIMO = 800;

export class ConsultasTrabajoBarberoPrisma implements ConsultasTrabajoBarbero {
  constructor(private readonly db: BaseDatos) {}

  async trabajo(barberiaId: string, barberoId: string, desde: Date, hasta: Date) {
    const [cobros, pendientes, noVinieron] = await Promise.all([
      this.db.cobro.findMany({
        where: { barberiaId, barberoId, creadoEn: { gte: desde, lt: hasta } },
        orderBy: { creadoEn: "asc" },
        take: MAXIMO,
        select: {
          id: true, metodo: true, precioCentavos: true, descuentoCentavos: true, cobradoCentavos: true, adelantoCentavos: true,
          porcentajeComision: true, comisionCentavos: true,
          devoluciones: { select: { comisionPerdidaCentavos: true } },
          reserva: { select: { inicio: true, servicio: { select: { nombre: true } }, cliente: { select: { nombre: true, dePaso: true } } } },
        },
      }),
      this.db.reserva.findMany({
        where: { barberiaId, barberoId, inicio: { gte: desde, lt: hasta }, estado: { in: ["PENDIENTE", "CONFIRMADA"] }, cobro: null },
        orderBy: { inicio: "asc" },
        take: MAXIMO,
        select: { id: true, inicio: true, precioCentavos: true, servicio: { select: { nombre: true } }, cliente: { select: { nombre: true } } },
      }),
      this.db.reserva.count({ where: { barberiaId, barberoId, inicio: { gte: desde, lt: hasta }, estado: "NO_ASISTIO" } }),
    ]);
    return {
      hechos: cobros.map((c) => ({
        cobroId: c.id,
        inicio: c.reserva.inicio,
        servicio: c.reserva.servicio.nombre,
        cliente: c.reserva.cliente.dePaso ? null : c.reserva.cliente.nombre,
        rapida: c.reserva.cliente.dePaso,
        metodo: c.metodo === "QR" ? "QR" as const : "EFECTIVO" as const,
        precioCentavos: c.precioCentavos,
        descuentoCentavos: c.descuentoCentavos,
        cobradoCentavos: c.cobradoCentavos,
        adelantoCentavos: c.adelantoCentavos,
        porcentajeComision: c.porcentajeComision,
        comisionCentavos: c.comisionCentavos,
        comisionPerdidaCentavos: c.devoluciones.reduce((s, d) => s + d.comisionPerdidaCentavos, 0),
      })).sort((a, b) => +a.inicio - +b.inicio),
      porAtender: pendientes.map((r) => ({
        reservaId: r.id, inicio: r.inicio, servicio: r.servicio.nombre, cliente: r.cliente.nombre, precioCentavos: r.precioCentavos,
      })),
      noVinieron,
    };
  }
}
