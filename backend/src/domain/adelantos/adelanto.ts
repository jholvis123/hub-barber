import { ErrorValidacion } from "../compartido/error-dominio.js";

/** Cómo cobra la barbería el adelanto de una cita (sin pasarela: QR del banco y revisión a mano). */
export interface AjustesAdelanto {
  activo: boolean;
  /** Parte del precio que se adelanta. */
  porcentaje: number;
  /** Minutos que se aparta el horario esperando el comprobante. */
  minutosPlazo: number;
}

/** QR del banco que el cliente paga. Vence al año: los bancos los renuevan. */
export interface QrCobro {
  clave: string;
  subidoEn: Date;
  venceEn: Date;
}

export interface CuentaCobro {
  barberiaId: string;
  ajustes: AjustesAdelanto;
  qr: QrCobro | null;
  /** Cuándo se avisó al dueño que el QR está por vencer (una vez por QR). */
  avisoVencimientoEn: Date | null;
}

export const PORCENTAJE_MIN = 10;
export const PORCENTAJE_MAX = 100;
export const PLAZO_MIN = 15;
export const PLAZO_MAX = 180;
export const DIAS_VIGENCIA_QR = 365;
export const DIAS_AVISO_VENCE_QR = 30;
const MS_DIA = 86_400_000;

export function ajustesAdelantoPorDefecto(): AjustesAdelanto {
  return { activo: false, porcentaje: 50, minutosPlazo: 30 };
}

export function validarAjustesAdelanto(a: AjustesAdelanto): AjustesAdelanto {
  if (!Number.isInteger(a.porcentaje) || a.porcentaje < PORCENTAJE_MIN || a.porcentaje > PORCENTAJE_MAX) {
    throw new ErrorValidacion(`El adelanto debe ser entre ${PORCENTAJE_MIN} % y ${PORCENTAJE_MAX} %`);
  }
  if (!Number.isInteger(a.minutosPlazo) || a.minutosPlazo < PLAZO_MIN || a.minutosPlazo > PLAZO_MAX) {
    throw new ErrorValidacion(`El plazo para pagar debe ser entre ${PLAZO_MIN} y ${PLAZO_MAX} minutos`);
  }
  return a;
}

export function venceQr(subidoEn: Date): Date {
  return new Date(+subidoEn + DIAS_VIGENCIA_QR * MS_DIA);
}

export function qrVigente(qr: QrCobro | null, ahora: Date): qr is QrCobro {
  return !!qr && qr.venceEn > ahora;
}

/** Solo se pide adelanto con el cobro activo y un QR vigente; si el QR vence, las citas se confirman como siempre. */
export function exigeAdelanto(cuenta: CuentaCobro, ahora: Date): boolean {
  return cuenta.ajustes.activo && qrVigente(cuenta.qr, ahora);
}

/** El QR vence en menos de un mes y aún no se avisó al dueño. */
export function debeAvisarVencimiento(cuenta: CuentaCobro, ahora: Date): boolean {
  if (!cuenta.ajustes.activo || !qrVigente(cuenta.qr, ahora) || cuenta.avisoVencimientoEn) return false;
  return +cuenta.qr.venceEn - +ahora <= DIAS_AVISO_VENCE_QR * MS_DIA;
}

/** Se redondea hacia arriba a la unidad: es lo que el cliente teclea en su app del banco. */
export function montoAdelanto(precioCentavos: number, porcentaje: number): number {
  return Math.min(precioCentavos, Math.ceil((precioCentavos * porcentaje) / 100 / 100) * 100);
}

/**
 * esperando: se envió el QR y falta el comprobante · en_revision: llegó el comprobante y el admin lo revisa ·
 * aprobado: el admin vio el dinero y la cita quedó confirmada · vencido: no llegó a tiempo y se liberó el horario ·
 * cancelado: la cita se canceló antes de aprobar.
 */
export const ESTADOS_PAGO_ADELANTO = ["esperando", "en_revision", "aprobado", "vencido", "cancelado"] as const;
export type EstadoPagoAdelanto = (typeof ESTADOS_PAGO_ADELANTO)[number];
export const ESTADOS_ABIERTOS: readonly EstadoPagoAdelanto[] = ["esperando", "en_revision"];

export interface PagoAdelanto {
  id: string;
  barberiaId: string;
  reservaId: string;
  montoCentavos: number;
  moneda: string;
  estado: EstadoPagoAdelanto;
  /** Hasta cuándo se espera el comprobante (solo cuenta en "esperando"). */
  venceEn: Date;
  /** Veces que el admin dijo "no llegó". */
  rechazos: number;
  comprobanteClave: string | null;
  comprobanteEn: Date | null;
  revisadoEn: Date | null;
  creadoEn: Date;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** Botones del admin sobre un comprobante. */
export const idBotonAdelanto = {
  recibido: (pagoId: string) => `ad:ok:${pagoId}`,
  noLlego: (pagoId: string) => `ad:no:${pagoId}`,
};

export function leerBotonAdelanto(id: string | null | undefined): { aprobado: boolean; pagoId: string } | null {
  const m = new RegExp(`^ad:(ok|no):(${UUID})$`).exec(id ?? "");
  return m ? { aprobado: m[1] === "ok", pagoId: m[2]! } : null;
}
