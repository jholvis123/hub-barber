import type { ClienteTarjeta, NuevoMovimientoSello, RepositorioSellos } from "../../../application/fidelidad/puertos/repositorio-sellos.js";
import { SALDO_VACIO, type SaldoSellos } from "../../../domain/fidelidad/tarjeta-sellos.js";
import type { BaseDatos } from "../prisma.js";

const SUMAS = ["visita", "manual"];

export class RepositorioSellosPrisma implements RepositorioSellos {
  constructor(private readonly db: BaseDatos) {}

  async saldo(barberiaId: string, clienteId: string): Promise<SaldoSellos> {
    return (await this.saldos(barberiaId, [clienteId])).get(clienteId) ?? SALDO_VACIO;
  }

  async saldos(barberiaId: string, clienteIds: string[]): Promise<Map<string, SaldoSellos>> {
    const mapa = new Map<string, SaldoSellos>();
    if (clienteIds.length === 0) return mapa;
    const where = { barberiaId, clienteId: { in: clienteIds } };
    const [totales, ultimos, canjes] = await Promise.all([
      this.db.movimientoSello.groupBy({ by: ["clienteId"], where, _sum: { cantidad: true } }),
      this.db.movimientoSello.groupBy({ by: ["clienteId"], where: { ...where, tipo: { in: SUMAS } }, _max: { creadoEn: true } }),
      this.db.movimientoSello.groupBy({ by: ["clienteId"], where: { ...where, tipo: "canje" }, _count: { _all: true } }),
    ]);
    for (const t of totales) mapa.set(t.clienteId, { saldo: t._sum.cantidad ?? 0, ultimoSello: null, canjes: 0 });
    for (const u of ultimos) {
      const s = mapa.get(u.clienteId);
      if (s) s.ultimoSello = u._max.creadoEn;
    }
    for (const c of canjes) {
      const s = mapa.get(c.clienteId);
      if (s) s.canjes = c._count._all;
    }
    return mapa;
  }

  async registrar(movimientos: NuevoMovimientoSello[]): Promise<boolean> {
    try {
      await this.db.$transaction(movimientos.map((data) => this.db.movimientoSello.create({ data })));
      return true;
    } catch (error) {
      // reserva_id es único: la cita ya movió la tarjeta.
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return false;
      throw error;
    }
  }

  async cliente(barberiaId: string, clienteId: string): Promise<ClienteTarjeta | null> {
    return this.db.cliente.findFirst({ where: { id: clienteId, barberiaId }, select: { id: true, nombre: true, telefono: true } });
  }

  async clientePorTelefono(barberiaId: string, telefono: string): Promise<ClienteTarjeta | null> {
    return this.db.cliente.findUnique({ where: { barberiaId_telefono: { barberiaId, telefono } }, select: { id: true, nombre: true, telefono: true } });
  }

  async clienteDeReserva(barberiaId: string, reservaId: string): Promise<ClienteTarjeta | null> {
    const r = await this.db.reserva.findFirst({ where: { id: reservaId, barberiaId }, select: { cliente: { select: { id: true, nombre: true, telefono: true } } } });
    return r?.cliente ?? null;
  }
}
