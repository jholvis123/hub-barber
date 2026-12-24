import type { MotivoSalida } from "../../../domain/caja/caja.js";
import type { SituacionCita } from "../../../domain/caja/dia-caja.js";
import type { MetodoCobro, QuienDescuenta } from "../../../domain/pagos/comision.js";
import type { TarjetaSellosDto } from "../../fidelidad/dto/tarjeta-sellos.dto.js";

export interface DatosCerrarCitaDto {
  /** Quién atendió. */
  barberoId: string;
  metodo: MetodoCobro;
  descuentoCentavos: number;
  descuentoPor: QuienDescuenta | null;
  /** El cliente usa el premio de su tarjeta de sellos: la cita sale gratis. */
  usarPremio: boolean;
}

export interface CobroRegistradoDto {
  reservaId: string;
  cobradoCentavos: number;
  cobradoTexto: string;
  /** Adelanto ya pagado por QR (0 si no hubo). */
  adelantoCentavos: number;
  /** Lo que se cobra en la barbería: cobrado menos el adelanto. */
  restoTexto: string;
  comisionCentavos: number;
  comisionTexto: string;
  porcentajeComision: number;
  metodo: MetodoCobro;
  /** false si no había caja abierta: el efectivo no se sumó a ninguna. */
  enCaja: boolean;
  /** Tarjeta de sellos del cliente después del cobro (null si la barbería no la usa). */
  tarjeta: TarjetaSellosDto | null;
  premioUsado: boolean;
}

export interface MovimientoCajaDto {
  id: string;
  tipo: "cobro" | "salida";
  metodo: MetodoCobro | null;
  motivo: MotivoSalida | null;
  titulo: string;
  detalle: string;
  montoCentavos: number;
  montoTexto: string;
  en: string;
}

export interface CajaDto {
  id: string;
  abierta: boolean;
  abiertaEn: string;
  abiertaPor: string | null;
  cerradaEn: string | null;
  cerradaPor: string | null;
  inicialCentavos: number;
  efectivoCentavos: number;
  qrCentavos: number;
  salidasCentavos: number;
  /** Efectivo que debería haber (al cerrar, el que había). */
  esperadoCentavos: number;
  contadoCentavos: number | null;
  /** contado − esperado: negativa si faltó. */
  diferenciaCentavos: number | null;
  cobros: number;
  textos: { inicial: string; efectivo: string; qr: string; salidas: string; esperado: string; contado: string | null; diferencia: string | null };
  movimientos: MovimientoCajaDto[];
}

export interface CitaPorCobrarDto {
  reservaId: string;
  inicio: string;
  precioCentavos: number;
  precioTexto: string;
  barbero: { id: string; nombre: string };
  servicio: { id: string; nombre: string };
  cliente: { nombre: string | null; telefono: string };
}

export interface BarberoDelDiaDto {
  barbero: { id: string; nombre: string };
  atendidos: number;
  pendientes: number;
  cobradoCentavos: number;
  comisionCentavos: number;
  textos: { cobrado: string; comision: string };
}

export interface CitaDelDiaDto {
  reservaId: string;
  inicio: string;
  cliente: string;
  servicio: string;
  barbero: { id: string; nombre: string };
  situacion: SituacionCita;
  /** Lo cobrado, o el precio si todavía no se cobró. */
  montoCentavos: number;
  montoTexto: string;
  adelantoCentavos: number;
}

/** El día completo: lo cobrado (con o sin caja), lo que falta y el detalle por barbero. */
export interface ResumenDiaDto {
  servicios: number;
  cobradoCentavos: number;
  efectivoCentavos: number;
  qrCentavos: number;
  adelantosRecibidosCentavos: number;
  faltaCobrarCentavos: number;
  sinCaja: { cobros: number; centavos: number; texto: string };
  textos: { cobrado: string; efectivo: string; qr: string; adelantos: string; faltaCobrar: string };
  porBarbero: BarberoDelDiaDto[];
  agenda: CitaDelDiaDto[];
}

export interface VistaCajaDto {
  moneda: string;
  caja: CajaDto | null;
  porCobrar: CitaPorCobrarDto[];
  hoy: ResumenDiaDto;
}

export interface DatosDevolucionDto {
  montoCentavos: number;
  /** La falla fue del barbero: pierde la comisión de lo devuelto. */
  culpaBarbero: boolean;
  nota: string | null;
}

export interface DevolucionRegistradaDto {
  reservaId: string;
  /** Total devuelto de la cita (con esta). */
  devueltoCentavos: number;
  devueltoTexto: string;
  comisionPerdidaCentavos: number;
  comisionPerdidaTexto: string;
  metodo: MetodoCobro;
  /** Salió de la caja abierta (efectivo). */
  deCaja: boolean;
}
