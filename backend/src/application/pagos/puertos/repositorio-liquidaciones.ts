import type { PeriodoPago } from "../../../domain/barberias/reglas-barberia.js";
import type { CalculoLiquidacion, LineaLiquidacion, TramoAcuerdo } from "../../../domain/pagos/liquidacion.js";

export interface BarberoLiquidable {
  id: string;
  nombre: string;
  activo: boolean;
  /** Desde cuándo está desactivado o archivado (null si está activo). */
  inactivoDesde: Date | null;
}

/** Lo que aún no entró en ninguna liquidación (creado antes del corte). */
export interface PendientesLiquidar {
  cobros: { barberoId: string; modalidad: string | null; porcentajeComision: number; comisionCentavos: number }[];
  /** Solo las que le quitan comisión al barbero. */
  devoluciones: { barberoId: string; comisionPerdidaCentavos: number; cliente: string | null; servicio: string; creadoEn: Date }[];
  adelantos: { barberoId: string; montoCentavos: number }[];
}

export interface CierreLeido {
  id: string;
  periodo: PeriodoPago;
  desde: Date;
  hasta: Date;
  cerradoEn: Date;
}

export interface LiquidacionLeida {
  id: string;
  cierreId: string;
  barbero: { id: string; nombre: string };
  acuerdoTexto: string;
  servicios: number;
  faltas: number;
  sueldoCentavos: number;
  totalCentavos: number;
  lineas: LineaLiquidacion[];
  pagadaEn: Date | null;
  metodoPago: string | null;
}

export interface NuevaLiquidacion extends CalculoLiquidacion {
  barberoId: string;
  acuerdoTexto: string;
  faltas: number;
}

export interface ResumenCierre extends CierreLeido {
  totalCentavos: number;
  liquidaciones: number;
  pagadas: number;
}

export interface RepositorioLiquidaciones {
  barberia(barberiaId: string): Promise<{ nombre: string; moneda: string; zonaHoraria: string } | null>;
  /** Todos los barberos (también los inactivos: pueden tener algo pendiente). */
  barberos(barberiaId: string): Promise<BarberoLiquidable[]>;
  ultimoCierre(barberiaId: string): Promise<CierreLeido | null>;
  cierrePorDesde(barberiaId: string, desde: Date): Promise<CierreLeido | null>;
  /** Los últimos cierres, del más nuevo al más viejo. */
  cierres(barberiaId: string, limite: number): Promise<ResumenCierre[]>;
  pendientes(barberiaId: string, corte: Date, barberoId?: string): Promise<PendientesLiquidar>;
  /** Acuerdos que empezaron antes de `hasta`, del más viejo al más nuevo. */
  acuerdos(barberiaId: string, hasta: Date, barberoId?: string): Promise<(TramoAcuerdo & { barberoId: string })[]>;
  liquidaciones(cierreId: string): Promise<LiquidacionLeida[]>;
  /** Liquidaciones cerradas de un barbero, de la más nueva a la más vieja. */
  historial(barberiaId: string, barberoId: string, limite: number): Promise<(LiquidacionLeida & { cierre: CierreLeido })[]>;
  /**
   * Guarda el cierre y sus liquidaciones, y marca como liquidado lo pendiente anterior al corte.
   * Lanza ErrorConflicto si ese periodo ya se cerró.
   */
  cerrar(datos: {
    barberiaId: string;
    periodo: PeriodoPago;
    desde: Date;
    hasta: Date;
    corte: Date;
    cerradoPorId: string | null;
    en: Date;
    liquidaciones: NuevaLiquidacion[];
  }): Promise<string>;
  /** false si no existe o ya estaba pagada. */
  marcarPagada(barberiaId: string, liquidacionId: string, datos: { en: Date; pagadaPorId: string | null; metodo: string }): Promise<boolean>;
}
