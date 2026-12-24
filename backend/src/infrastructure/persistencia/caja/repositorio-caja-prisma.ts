import type { CajaLeida, CobroDeCaja, RepositorioCaja, SalidaDeCaja } from "../../../application/caja/puertos/repositorio-caja.js";
import { MOTIVOS_SALIDA, type MotivoSalida } from "../../../domain/caja/caja.js";
import { traducirUnicos } from "../errores-prisma.js";
import type { BaseDatos } from "../prisma.js";

const YA_ABIERTA = { cajas_una_abierta: "Ya hay una caja abierta", barberia_id: "Ya hay una caja abierta" };

export class RepositorioCajaPrisma implements RepositorioCaja {
  constructor(private readonly db: BaseDatos) {}

  async actual(barberiaId: string): Promise<CajaLeida | null> {
    return (await this.abierta(barberiaId)) ?? this.leer(await this.db.caja.findFirst({ where: { barberiaId }, orderBy: { abiertaEn: "desc" } }));
  }

  async abierta(barberiaId: string): Promise<CajaLeida | null> {
    return this.leer(await this.db.caja.findFirst({ where: { barberiaId, cerradaEn: null } }));
  }

  async porId(barberiaId: string, cajaId: string): Promise<CajaLeida | null> {
    return this.leer(await this.db.caja.findFirst({ where: { id: cajaId, barberiaId } }));
  }

  async movimientos(cajaId: string): Promise<{ cobros: CobroDeCaja[]; salidas: SalidaDeCaja[] }> {
    const [cobros, salidas] = await Promise.all([
      this.db.cobro.findMany({
        where: { cajaId },
        orderBy: { creadoEn: "desc" },
        include: {
          barbero: { select: { nombre: true } },
          reserva: { select: { cliente: { select: { nombre: true } }, servicio: { select: { nombre: true } } } },
        },
      }),
      this.db.salidaCaja.findMany({ where: { cajaId }, orderBy: { creadoEn: "desc" }, include: { barbero: { select: { id: true, nombre: true } } } }),
    ]);
    return {
      cobros: cobros.map((c) => ({
        id: c.id,
        metodo: c.metodo === "QR" ? "QR" : "EFECTIVO",
        cobradoCentavos: c.cobradoCentavos,
        adelantoCentavos: c.adelantoCentavos,
        creadoEn: c.creadoEn,
        cliente: c.reserva.cliente.nombre,
        servicio: c.reserva.servicio.nombre,
        barbero: c.barbero.nombre,
      })),
      salidas: salidas.map((s) => ({
        id: s.id,
        motivo: (MOTIVOS_SALIDA as readonly string[]).includes(s.motivo) ? (s.motivo as MotivoSalida) : "otro",
        montoCentavos: s.montoCentavos,
        nota: s.nota,
        barbero: s.barbero,
        creadoEn: s.creadoEn,
      })),
    };
  }

  async abrir(d: { barberiaId: string; inicialCentavos: number; abiertaPorId: string | null; en: Date; sueltosDesde: Date }): Promise<CajaLeida> {
    const fila = await traducirUnicos(YA_ABIERTA, () =>
      this.db.$transaction(async (tx) => {
        const caja = await tx.caja.create({ data: { barberiaId: d.barberiaId, inicialCentavos: d.inicialCentavos, abiertaPorId: d.abiertaPorId, abiertaEn: d.en } });
        // Lo cobrado hoy sin caja y los registros rápidos sin caja entran en la que se abre.
        await tx.cobro.updateMany({
          where: { barberiaId: d.barberiaId, cajaId: null, OR: [{ creadoEn: { gte: d.sueltosDesde } }, { reserva: { cliente: { dePaso: true } } }] },
          data: { cajaId: caja.id },
        });
        return caja;
      }),
    );
    return (await this.leer(fila))!;
  }

  async agregarSalida(d: Parameters<RepositorioCaja["agregarSalida"]>[0]): Promise<void> {
    await this.db.salidaCaja.create({
      data: { cajaId: d.cajaId, motivo: d.motivo, barberoId: d.barberoId, montoCentavos: d.montoCentavos, nota: d.nota, registradoPorId: d.registradoPorId, creadoEn: d.en },
    });
  }

  async cerrar(cajaId: string, d: { en: Date; cerradaPorId: string | null; esperadoCentavos: number; contadoCentavos: number }): Promise<void> {
    await this.db.caja.update({
      where: { id: cajaId },
      data: { cerradaEn: d.en, cerradaPorId: d.cerradaPorId, esperadoCentavos: d.esperadoCentavos, contadoCentavos: d.contadoCentavos },
    });
  }

  async reabrir(cajaId: string): Promise<void> {
    await traducirUnicos(YA_ABIERTA, () =>
      this.db.caja.update({ where: { id: cajaId }, data: { cerradaEn: null, cerradaPorId: null, esperadoCentavos: null, contadoCentavos: null } }),
    );
  }

  async barberia(barberiaId: string): Promise<{ moneda: string; zonaHoraria: string; nombre: string } | null> {
    return this.db.barberia.findUnique({ where: { id: barberiaId }, select: { moneda: true, zonaHoraria: true, nombre: true } });
  }

  /** Agrega los nombres de quién abrió y cerró. */
  private async leer(
    fila: { id: string; barberiaId: string; inicialCentavos: number; abiertaEn: Date; abiertaPorId: string | null; cerradaEn: Date | null; cerradaPorId: string | null; esperadoCentavos: number | null; contadoCentavos: number | null } | null,
  ): Promise<CajaLeida | null> {
    if (!fila) return null;
    const ids = [fila.abiertaPorId, fila.cerradaPorId].filter((id): id is string => id !== null);
    const personas = ids.length ? await this.db.administrador.findMany({ where: { id: { in: ids } }, select: { id: true, nombre: true } }) : [];
    const nombre = (id: string | null) => personas.find((p) => p.id === id)?.nombre ?? null;
    return {
      id: fila.id,
      barberiaId: fila.barberiaId,
      inicialCentavos: fila.inicialCentavos,
      abiertaEn: fila.abiertaEn,
      abiertaPor: nombre(fila.abiertaPorId),
      cerradaEn: fila.cerradaEn,
      cerradaPor: nombre(fila.cerradaPorId),
      esperadoCentavos: fila.esperadoCentavos,
      contadoCentavos: fila.contadoCentavos,
    };
  }
}
