import type { PeriodoPago } from "../../../domain/barberias/reglas-barberia.js";
import type { TipoLinea } from "../../../domain/pagos/liquidacion.js";

export const METODOS_PAGO_BARBERO = ["efectivo", "transferencia", "qr"] as const;
export type MetodoPagoBarbero = (typeof METODOS_PAGO_BARBERO)[number];

export interface LineaLiquidacionDto {
  tipo: TipoLinea;
  concepto: string;
  nota: string;
  montoCentavos: number;
  /** "+ Bs 520", "− Bs 24" o "—". */
  montoTexto: string;
}

export interface LiquidacionDto {
  /** null mientras el periodo sigue abierto. */
  id: string | null;
  barbero: { id: string; nombre: string };
  acuerdoTexto: string;
  servicios: number;
  faltas: number;
  /** Si cobra sueldo (las faltas pueden descontarle). */
  conSueldo: boolean;
  totalCentavos: number;
  totalTexto: string;
  /** El total es negativo: queda debiendo y se descuenta el periodo siguiente. */
  debe: boolean;
  lineas: LineaLiquidacionDto[];
  pagadaEn: string | null;
  metodoPago: MetodoPagoBarbero | null;
}

export interface PeriodoPagoDto {
  /** Primer y último día (YYYY-MM-DD, hora local). */
  desde: string;
  hasta: string;
  etiqueta: string;
  periodo: PeriodoPago;
  cerrado: boolean;
  cerradoEn: string | null;
  /** Ya pasó su último día. */
  terminado: boolean;
  /** Se puede cerrar desde su último día. */
  puedeCerrar: boolean;
  /** Primer día en que se puede cerrar. */
  cierraDesde: string;
}

export interface PagosEquipoDto {
  moneda: string;
  periodo: PeriodoPagoDto;
  totalCentavos: number;
  totalTexto: string;
  servicios: number;
  liquidaciones: LiquidacionDto[];
  /** Periodo abierto primero y luego los cerrados, del más nuevo al más viejo. */
  periodos: { desde: string; etiqueta: string; cerrado: boolean; totalTexto: string; pagadas: number; liquidaciones: number }[];
}

export interface MisPagosDto {
  moneda: string;
  periodo: PeriodoPagoDto;
  /** Lo que va sumando en el periodo abierto. */
  actual: LiquidacionDto;
  anteriores: (LiquidacionDto & { etiqueta: string })[];
}
