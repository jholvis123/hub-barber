import type {
  BarberoLiquidable,
  CierreLeido,
  LiquidacionLeida,
  PendientesLiquidar,
  RepositorioLiquidaciones,
  ResumenCierre,
} from "../../../application/pagos/puertos/repositorio-liquidaciones.js";
import { MODALIDADES_PAGO, PERIODOS_PAGO, type ModalidadPago, type PeriodoPago } from "../../../domain/barberias/reglas-barberia.js";
import type { LineaLiquidacion, TipoLinea, TramoAcuerdo } from "../../../domain/pagos/liquidacion.js";
import { traducirUnicos } from "../errores-prisma.js";
import type { BaseDatos } from "../prisma.js";

const TIPOS_LINEA: readonly TipoLinea[] = ["sueldo", "faltas", "comisiones", "servicios", "devolucion", "adelantos", "saldo"];

interface FilaCierre {
  id: string;
  periodo: string;
  desde: Date;
  hasta: Date;
  cerradoEn: Date;
}

interface FilaLiquidacion {
  id: string;
  cierreId: string;
  acuerdoTexto: string;
  servicios: number;
  faltas: number;
  sueldoCentavos: number;
  totalCentavos: number;
  lineas: unknown;
  pagadaEn: Date | null;
  metodoPago: string | null;
  barbero: { id: string; nombre: string };
}

const SELECCION_LIQUIDACION = {
  id: true,
  cierreId: true,
  acuerdoTexto: true,
  servicios: true,
  faltas: true,
  sueldoCentavos: true,
  totalCentavos: true,
  lineas: true,
  pagadaEn: true,
  metodoPago: true,
  barbero: { select: { id: true, nombre: true } },
} as const;

export class RepositorioLiquidacionesPrisma implements RepositorioLiquidaciones {
  constructor(private readonly db: BaseDatos) {}

  barberia(barberiaId: string) {
    return this.db.barberia.findUnique({ where: { id: barberiaId }, select: { nombre: true, moneda: true, zonaHoraria: true } });
  }

  barberos(barberiaId: string): Promise<BarberoLiquidable[]> {
    return this.db.barbero.findMany({ where: { barberiaId }, orderBy: [{ orden: "asc" }, { nombre: "asc" }], select: { id: true, nombre: true, activo: true, inactivoDesde: true } });
  }

  async ultimoCierre(barberiaId: string): Promise<CierreLeido | null> {
    const fila = await this.db.cierrePeriodo.findFirst({ where: { barberiaId }, orderBy: { desde: "desc" } });
    return fila ? aCierre(fila) : null;
  }

  async cierrePorDesde(barberiaId: string, desde: Date): Promise<CierreLeido | null> {
    const fila = await this.db.cierrePeriodo.findUnique({ where: { barberiaId_desde: { barberiaId, desde } } });
    return fila ? aCierre(fila) : null;
  }

  async cierres(barberiaId: string, limite: number): Promise<ResumenCierre[]> {
    const filas = await this.db.cierrePeriodo.findMany({
      where: { barberiaId },
      orderBy: { desde: "desc" },
      take: limite,
      include: { liquidaciones: { select: { totalCentavos: true, pagadaEn: true } } },
    });
    return filas.map((f) => ({
      ...aCierre(f),
      totalCentavos: f.liquidaciones.reduce((a, l) => a + l.totalCentavos, 0),
      liquidaciones: f.liquidaciones.length,
      pagadas: f.liquidaciones.filter((l) => l.pagadaEn !== null).length,
    }));
  }

  async pendientes(barberiaId: string, corte: Date, barberoId?: string): Promise<PendientesLiquidar> {
    const delBarbero = barberoId ? { barberoId } : {};
    const [cobros, devoluciones, adelantos] = await Promise.all([
      this.db.cobro.findMany({
        where: { barberiaId, liquidacionId: null, creadoEn: { lt: corte }, ...delBarbero },
        select: { barberoId: true, modalidad: true, porcentajeComision: true, comisionCentavos: true },
      }),
      this.db.devolucion.findMany({
        where: { barberiaId, liquidacionId: null, creadoEn: { lt: corte }, comisionPerdidaCentavos: { gt: 0 }, ...delBarbero },
        orderBy: { creadoEn: "asc" },
        select: {
          barberoId: true,
          comisionPerdidaCentavos: true,
          creadoEn: true,
          cobro: { select: { reserva: { select: { cliente: { select: { nombre: true } }, servicio: { select: { nombre: true } } } } } },
        },
      }),
      this.db.salidaCaja.findMany({
        where: { caja: { barberiaId }, motivo: "adelanto", liquidacionId: null, creadoEn: { lt: corte }, barberoId: barberoId ?? { not: null } },
        select: { barberoId: true, montoCentavos: true },
      }),
    ]);
    return {
      cobros,
      devoluciones: devoluciones.map((d) => ({
        barberoId: d.barberoId,
        comisionPerdidaCentavos: d.comisionPerdidaCentavos,
        creadoEn: d.creadoEn,
        cliente: d.cobro.reserva.cliente.nombre,
        servicio: d.cobro.reserva.servicio.nombre,
      })),
      adelantos: adelantos.flatMap((a) => (a.barberoId ? [{ barberoId: a.barberoId, montoCentavos: a.montoCentavos }] : [])),
    };
  }

  async acuerdos(barberiaId: string, hasta: Date, barberoId?: string): Promise<(TramoAcuerdo & { barberoId: string })[]> {
    const filas = await this.db.acuerdoPago.findMany({
      where: { barberiaId, desde: { lt: hasta }, ...(barberoId ? { barberoId } : {}) },
      orderBy: { desde: "asc" },
      select: { barberoId: true, modalidad: true, sueldoCentavos: true, porcentaje: true, desde: true },
    });
    return filas.map((f) => ({
      ...f,
      modalidad: (MODALIDADES_PAGO as readonly string[]).includes(f.modalidad) ? (f.modalidad as ModalidadPago) : "sueldo",
    }));
  }

  async liquidaciones(cierreId: string): Promise<LiquidacionLeida[]> {
    const filas = await this.db.liquidacion.findMany({
      where: { cierreId },
      orderBy: { barbero: { orden: "asc" } },
      select: SELECCION_LIQUIDACION,
    });
    return filas.map(aLiquidacion);
  }

  async historial(barberiaId: string, barberoId: string, limite: number) {
    const filas = await this.db.liquidacion.findMany({
      where: { barberiaId, barberoId },
      orderBy: { cierre: { desde: "desc" } },
      take: limite,
      select: { ...SELECCION_LIQUIDACION, cierre: true },
    });
    return filas.map((f) => ({ ...aLiquidacion(f), cierre: aCierre(f.cierre) }));
  }

  async cerrar(d: Parameters<RepositorioLiquidaciones["cerrar"]>[0]): Promise<string> {
    return traducirUnicos({ barberia_id: "Este periodo ya se cerró" }, () =>
      this.db.$transaction(async (tx) => {
        const cierre = await tx.cierrePeriodo.create({
          data: { barberiaId: d.barberiaId, periodo: d.periodo, desde: d.desde, hasta: d.hasta, cerradoEn: d.en, cerradoPorId: d.cerradoPorId },
          select: { id: true },
        });
        for (const l of d.liquidaciones) {
          const { id } = await tx.liquidacion.create({
            data: {
              barberiaId: d.barberiaId,
              cierreId: cierre.id,
              barberoId: l.barberoId,
              acuerdoTexto: l.acuerdoTexto,
              servicios: l.servicios,
              faltas: l.faltas,
              sueldoCentavos: l.sueldoCentavos,
              faltasCentavos: l.faltasCentavos,
              comisionesCentavos: l.comisionesCentavos,
              devolucionesCentavos: l.devolucionesCentavos,
              adelantosCentavos: l.adelantosCentavos,
              saldoAnteriorCentavos: l.saldoAnteriorCentavos,
              totalCentavos: l.totalCentavos,
              lineas: l.lineas.map((x) => ({ ...x })),
            },
            select: { id: true },
          });
          const pendiente = { barberoId: l.barberoId, liquidacionId: null, creadoEn: { lt: d.corte } };
          await tx.cobro.updateMany({ where: { barberiaId: d.barberiaId, ...pendiente }, data: { liquidacionId: id } });
          await tx.devolucion.updateMany({ where: { barberiaId: d.barberiaId, ...pendiente }, data: { liquidacionId: id } });
          await tx.salidaCaja.updateMany({ where: { caja: { barberiaId: d.barberiaId }, motivo: "adelanto", ...pendiente }, data: { liquidacionId: id } });
        }
        return cierre.id;
      }),
    );
  }

  async marcarPagada(barberiaId: string, liquidacionId: string, d: { en: Date; pagadaPorId: string | null; metodo: string }): Promise<boolean> {
    const { count } = await this.db.liquidacion.updateMany({
      where: { id: liquidacionId, barberiaId, pagadaEn: null, totalCentavos: { gt: 0 } },
      data: { pagadaEn: d.en, pagadaPorId: d.pagadaPorId, metodoPago: d.metodo },
    });
    return count > 0;
  }
}

function aCierre(f: FilaCierre): CierreLeido {
  const periodo: PeriodoPago = (PERIODOS_PAGO as readonly string[]).includes(f.periodo) ? (f.periodo as PeriodoPago) : "mensual";
  return { id: f.id, periodo, desde: f.desde, hasta: f.hasta, cerradoEn: f.cerradoEn };
}

function aLiquidacion(f: FilaLiquidacion): LiquidacionLeida {
  return {
    id: f.id,
    cierreId: f.cierreId,
    barbero: f.barbero,
    acuerdoTexto: f.acuerdoTexto,
    servicios: f.servicios,
    faltas: f.faltas,
    sueldoCentavos: f.sueldoCentavos,
    totalCentavos: f.totalCentavos,
    lineas: leerLineas(f.lineas),
    pagadaEn: f.pagadaEn,
    metodoPago: f.metodoPago,
  };
}

function leerLineas(valor: unknown): LineaLiquidacion[] {
  if (!Array.isArray(valor)) return [];
  return valor.flatMap((x) => {
    if (!x || typeof x !== "object") return [];
    const l = x as Record<string, unknown>;
    if (!TIPOS_LINEA.includes(l.tipo as TipoLinea) || typeof l.montoCentavos !== "number") return [];
    return [{ tipo: l.tipo as TipoLinea, concepto: String(l.concepto ?? ""), nota: String(l.nota ?? ""), montoCentavos: l.montoCentavos }];
  });
}
