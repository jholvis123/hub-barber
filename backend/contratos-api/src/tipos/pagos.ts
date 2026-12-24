// ─── Liquidación del equipo y devoluciones ───

import type { MetodoCobro } from "./admin.js";

export type MetodoPagoBarbero = "efectivo" | "transferencia" | "qr";
export type TipoLineaLiquidacion = "sueldo" | "faltas" | "comisiones" | "servicios" | "devolucion" | "adelantos" | "saldo";

export interface LineaLiquidacion {
  tipo: TipoLineaLiquidacion;
  concepto: string;
  nota: string;
  /** Con signo: lo que suma es positivo, lo que resta negativo. */
  montoCentavos: number;
  /** "+ Bs 520", "− Bs 24" o "—". */
  montoTexto: string;
}

export interface LiquidacionBarbero {
  /** null mientras el periodo sigue abierto. */
  id: string | null;
  barbero: { id: string; nombre: string };
  acuerdoTexto: string;
  servicios: number;
  faltas: number;
  /** Cobra sueldo: las faltas pueden descontarle. */
  conSueldo: boolean;
  totalCentavos: number;
  totalTexto: string;
  /** Total negativo: queda debiendo y se descuenta el periodo siguiente. */
  debe: boolean;
  lineas: LineaLiquidacion[];
  pagadaEn: string | null;
  metodoPago: MetodoPagoBarbero | null;
}

export interface PeriodoPagoPanel {
  /** Primer y último día (YYYY-MM-DD). */
  desde: string;
  hasta: string;
  etiqueta: string;
  periodo: "mensual" | "quincenal" | "semanal";
  cerrado: boolean;
  cerradoEn: string | null;
  terminado: boolean;
  puedeCerrar: boolean;
  /** Primer día en que se puede cerrar. */
  cierraDesde: string;
}

export interface PagosEquipo {
  moneda: string;
  periodo: PeriodoPagoPanel;
  totalCentavos: number;
  totalTexto: string;
  servicios: number;
  liquidaciones: LiquidacionBarbero[];
  /** El abierto primero y luego los cerrados, del más nuevo al más viejo. */
  periodos: { desde: string; etiqueta: string; cerrado: boolean; totalTexto: string; pagadas: number; liquidaciones: number }[];
}

export interface DatosCerrarPeriodo {
  desde: string;
  /** { barberoId: días sin permiso } */
  faltas: Record<string, number>;
}

export interface MisPagos {
  moneda: string;
  periodo: PeriodoPagoPanel;
  actual: LiquidacionBarbero;
  anteriores: (LiquidacionBarbero & { etiqueta: string })[];
}

export interface DatosDevolucion {
  montoCentavos: number;
  /** Fue falla del barbero: pierde la comisión de lo devuelto. */
  culpaBarbero: boolean;
  nota: string | null;
}

export interface DevolucionRegistrada {
  reservaId: string;
  devueltoCentavos: number;
  devueltoTexto: string;
  comisionPerdidaCentavos: number;
  comisionPerdidaTexto: string;
  metodo: MetodoCobro;
  /** Salió de la caja abierta. */
  deCaja: boolean;
}

export type RangoTrabajo = "hoy" | "semana" | "periodo";

export interface ServicioHecho {
  id: string;
  inicio: string;
  servicio: string;
  /** null en un registro rápido (cliente de paso). */
  cliente: string | null;
  rapida: boolean;
  metodo: "EFECTIVO" | "QR";
  precioTexto: string;
  descuentoCentavos: number;
  descuentoTexto: string;
  cobradoTexto: string;
  adelantoCentavos: number;
  adelantoTexto: string;
  porcentajeComision: number;
  comisionCentavos: number;
  comisionTexto: string;
  perdidaCentavos: number;
  perdidaTexto: string;
}

/** Lo que hizo el barbero: cada servicio, cuánto le toca de cada uno y el resumen por tipo de servicio. */
export interface MiTrabajo {
  rango: RangoTrabajo;
  desde: string;
  hasta: string;
  etiqueta: string;
  zonaHoraria: string;
  acuerdoTexto: string;
  resumen: {
    servicios: number;
    comisionTexto: string;
    cobradoTexto: string;
    efectivoTexto: string;
    qrTexto: string;
    conCita: number;
    rapidas: number;
    noVinieron: number;
    porAtender: number;
  };
  porServicio: { servicio: string; cantidad: number; rapidas: number; comisionCentavos: number; comisionTexto: string; cobradoTexto: string }[];
  hechos: ServicioHecho[];
  porAtender: { id: string; inicio: string; servicio: string; cliente: string | null; precioTexto: string }[];
}
