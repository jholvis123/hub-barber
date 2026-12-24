import type { MotivoSalida } from "../../../domain/caja/caja.js";
import type { MetodoCobro } from "../../../domain/pagos/comision.js";

export interface CajaLeida {
  id: string;
  barberiaId: string;
  inicialCentavos: number;
  abiertaEn: Date;
  abiertaPor: string | null;
  cerradaEn: Date | null;
  cerradaPor: string | null;
  esperadoCentavos: number | null;
  contadoCentavos: number | null;
}

export interface CobroDeCaja {
  id: string;
  metodo: MetodoCobro;
  cobradoCentavos: number;
  /** Adelanto por QR incluido en el cobro. */
  adelantoCentavos: number;
  creadoEn: Date;
  cliente: string | null;
  servicio: string;
  barbero: string;
}

export interface SalidaDeCaja {
  id: string;
  motivo: MotivoSalida;
  montoCentavos: number;
  nota: string | null;
  barbero: { id: string; nombre: string } | null;
  creadoEn: Date;
}

export interface RepositorioCaja {
  /** La abierta, o si no hay, la última que se cerró. */
  actual(barberiaId: string): Promise<CajaLeida | null>;
  abierta(barberiaId: string): Promise<CajaLeida | null>;
  porId(barberiaId: string, cajaId: string): Promise<CajaLeida | null>;
  movimientos(cajaId: string): Promise<{ cobros: CobroDeCaja[]; salidas: SalidaDeCaja[] }>;
  /**
   * Lanza ErrorConflicto si ya hay una abierta. Suma a la nueva caja los cobros sueltos (sin caja) hechos desde
   * `sueltosDesde` y los registros rápidos sin caja de cualquier día.
   */
  abrir(datos: { barberiaId: string; inicialCentavos: number; abiertaPorId: string | null; en: Date; sueltosDesde: Date }): Promise<CajaLeida>;
  agregarSalida(datos: {
    cajaId: string;
    motivo: MotivoSalida;
    barberoId: string | null;
    montoCentavos: number;
    nota: string | null;
    registradoPorId: string | null;
    en: Date;
  }): Promise<void>;
  cerrar(cajaId: string, datos: { en: Date; cerradaPorId: string | null; esperadoCentavos: number; contadoCentavos: number }): Promise<void>;
  /** Lanza ErrorConflicto si ya hay otra abierta. */
  reabrir(cajaId: string): Promise<void>;
  /** Moneda y zona de la barbería (null si no existe). */
  barberia(barberiaId: string): Promise<{ moneda: string; zonaHoraria: string; nombre: string } | null>;
}
