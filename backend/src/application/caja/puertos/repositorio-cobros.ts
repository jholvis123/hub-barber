import type { MetodoCobro, QuienDescuenta } from "../../../domain/pagos/comision.js";

export interface NuevoCobro {
  barberiaId: string;
  reservaId: string;
  barberoId: string;
  cajaId: string | null;
  metodo: MetodoCobro;
  precioCentavos: number;
  descuentoCentavos: number;
  descuentoPor: QuienDescuenta | null;
  cobradoCentavos: number;
  /** Parte ya pagada por QR (adelanto verificado): no entra como efectivo. */
  adelantoCentavos: number;
  modalidad: string | null;
  porcentajeComision: number;
  baseComisionCentavos: number;
  comisionCentavos: number;
  registradoPorId: string | null;
  creadoEn: Date;
}

export interface CitaPorCobrar {
  reservaId: string;
  inicio: Date;
  precioCentavos: number;
  barbero: { id: string; nombre: string };
  servicio: { id: string; nombre: string };
  cliente: { nombre: string | null; telefono: string };
  /** Adelanto verificado, ya pagado por QR (0 si no hubo). */
  adelantoCentavos: number;
}

export interface RepositorioCobros {
  yaCobrada(barberiaId: string, reservaId: string): Promise<boolean>;
  /** Nombre del barbero si es de la barbería y está activo. */
  barberoActivo(barberiaId: string, barberoId: string): Promise<string | null>;
  /** % de comisión que tiene el servicio en la barbería (null si no tiene). */
  comisionServicio(barberiaId: string, servicioId: string): Promise<number | null>;
  /**
   * Guarda el cobro y, si `completar`, pasa la cita a COMPLETADA en la misma transacción.
   * Lanza ErrorConflicto si la cita ya tenía cobro.
   */
  registrar(cobro: NuevoCobro, completar: boolean): Promise<void>;
  /** Citas atendidas sin cobrar que empezaron desde `desde`. */
  porCobrar(barberiaId: string, desde: Date): Promise<CitaPorCobrar[]>;
}
