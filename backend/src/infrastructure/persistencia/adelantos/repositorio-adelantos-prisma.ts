import type { PagoAdelantoDetalle, RepositorioAdelantos } from "../../../application/adelantos/puertos/repositorio-adelantos.js";
import {
  ajustesAdelantoPorDefecto, ESTADOS_ABIERTOS, ESTADOS_PAGO_ADELANTO, type AjustesAdelanto, type CuentaCobro, type EstadoPagoAdelanto,
  type PagoAdelanto, type QrCobro,
} from "../../../domain/adelantos/adelanto.js";
import type { BaseDatos } from "../prisma.js";

type FilaPago = {
  id: string; barberiaId: string; reservaId: string; montoCentavos: number; moneda: string; estado: string; venceEn: Date; rechazos: number;
  comprobanteClave: string | null; comprobanteEn: Date | null; revisadoEn: Date | null; creadoEn: Date;
};

const DETALLE = {
  reserva: {
    select: {
      inicio: true, estado: true, precioCentavos: true,
      servicio: { select: { nombre: true } }, barbero: { select: { nombre: true } }, cliente: { select: { nombre: true, telefono: true } },
    },
  },
} as const;

type FilaDetalle = FilaPago & {
  reserva: { inicio: Date; estado: string; precioCentavos: number; servicio: { nombre: string }; barbero: { nombre: string }; cliente: { nombre: string | null; telefono: string } };
};

function aPago(f: FilaPago): PagoAdelanto {
  return {
    id: f.id, barberiaId: f.barberiaId, reservaId: f.reservaId, montoCentavos: f.montoCentavos, moneda: f.moneda,
    estado: (ESTADOS_PAGO_ADELANTO as readonly string[]).includes(f.estado) ? f.estado as EstadoPagoAdelanto : "cancelado",
    venceEn: f.venceEn, rechazos: f.rechazos, comprobanteClave: f.comprobanteClave, comprobanteEn: f.comprobanteEn,
    revisadoEn: f.revisadoEn, creadoEn: f.creadoEn,
  };
}

function aDetalle(f: FilaDetalle): PagoAdelantoDetalle {
  const r = f.reserva;
  return {
    ...aPago(f),
    reserva: { inicio: r.inicio, estado: r.estado, servicio: r.servicio.nombre, barbero: r.barbero.nombre, cliente: r.cliente.nombre,
      telefono: r.cliente.telefono, precioCentavos: r.precioCentavos },
  };
}

export class RepositorioAdelantosPrisma implements RepositorioAdelantos {
  constructor(private readonly db: BaseDatos) {}

  async cuenta(barberiaId: string): Promise<CuentaCobro> {
    const f = await this.db.cuentaCobro.findUnique({ where: { barberiaId } });
    if (!f) return { barberiaId, ajustes: ajustesAdelantoPorDefecto(), qr: null, avisoVencimientoEn: null };
    return {
      barberiaId,
      ajustes: { activo: f.activo, porcentaje: f.porcentaje, minutosPlazo: f.minutosPlazo },
      qr: f.qrClave && f.qrSubidoEn && f.qrVenceEn ? { clave: f.qrClave, subidoEn: f.qrSubidoEn, venceEn: f.qrVenceEn } : null,
      avisoVencimientoEn: f.avisoVencimientoEn,
    };
  }

  async guardarAjustes(barberiaId: string, a: AjustesAdelanto): Promise<void> {
    const datos = { activo: a.activo, porcentaje: a.porcentaje, minutosPlazo: a.minutosPlazo };
    await this.db.cuentaCobro.upsert({ where: { barberiaId }, create: { barberiaId, ...datos }, update: datos });
  }

  async guardarQr(barberiaId: string, qr: QrCobro | null): Promise<void> {
    const datos = { qrClave: qr?.clave ?? null, qrSubidoEn: qr?.subidoEn ?? null, qrVenceEn: qr?.venceEn ?? null, avisoVencimientoEn: null };
    await this.db.cuentaCobro.upsert({ where: { barberiaId }, create: { barberiaId, ...datos }, update: datos });
  }

  async marcarAvisoVencimiento(barberiaId: string, en: Date): Promise<void> {
    await this.db.cuentaCobro.updateMany({ where: { barberiaId }, data: { avisoVencimientoEn: en } });
  }

  async crearPago(p: PagoAdelanto): Promise<void> {
    await this.db.pagoAdelanto.create({
      data: {
        id: p.id, barberiaId: p.barberiaId, reservaId: p.reservaId, montoCentavos: p.montoCentavos, moneda: p.moneda, estado: p.estado,
        venceEn: p.venceEn, rechazos: p.rechazos, creadoEn: p.creadoEn,
      },
    });
  }

  async pago(barberiaId: string, id: string): Promise<PagoAdelantoDetalle | null> {
    const f = await this.db.pagoAdelanto.findFirst({ where: { id, barberiaId }, include: DETALLE });
    return f ? aDetalle(f) : null;
  }

  async deReserva(barberiaId: string, reservaId: string): Promise<PagoAdelanto | null> {
    const f = await this.db.pagoAdelanto.findFirst({ where: { reservaId, barberiaId } });
    return f ? aPago(f) : null;
  }

  async abiertoDelCliente(barberiaId: string, telefono: string): Promise<PagoAdelantoDetalle | null> {
    const f = await this.db.pagoAdelanto.findFirst({
      where: { barberiaId, estado: { in: [...ESTADOS_ABIERTOS] }, reserva: { estado: "PENDIENTE", cliente: { telefono } } },
      orderBy: { creadoEn: "desc" },
      include: DETALLE,
    });
    return f ? aDetalle(f) : null;
  }

  async cambiar(barberiaId: string, id: string, desde: readonly EstadoPagoAdelanto[],
    cambios: Parameters<RepositorioAdelantos["cambiar"]>[3]): Promise<boolean> {
    const { count } = await this.db.pagoAdelanto.updateMany({ where: { id, barberiaId, estado: { in: [...desde] } }, data: cambios });
    return count === 1;
  }

  async listar(barberiaId: string, estados: readonly EstadoPagoAdelanto[], limite: number): Promise<PagoAdelantoDetalle[]> {
    const filas = await this.db.pagoAdelanto.findMany({
      where: { barberiaId, estado: { in: [...estados] } }, orderBy: [{ comprobanteEn: { sort: "desc", nulls: "last" } }, { creadoEn: "desc" }],
      take: limite, include: DETALLE,
    });
    return filas.map(aDetalle);
  }

  async aprobadoDe(barberiaId: string, reservaId: string): Promise<number> {
    const f = await this.db.pagoAdelanto.findFirst({ where: { barberiaId, reservaId, estado: "aprobado" }, select: { montoCentavos: true } });
    return f?.montoCentavos ?? 0;
  }
}
