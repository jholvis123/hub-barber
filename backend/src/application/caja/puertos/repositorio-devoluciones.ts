import type { MetodoCobro } from "../../../domain/pagos/comision.js";

export interface CobroDevolvible {
  id: string;
  barberoId: string;
  metodo: MetodoCobro;
  cobradoCentavos: number;
  comisionCentavos: number;
  /** Lo ya devuelto antes. */
  devueltoCentavos: number;
  /** Comisión que ya perdió en devoluciones anteriores. */
  perdidaCentavos: number;
  cliente: string | null;
  servicio: string;
}

export interface NuevaDevolucion {
  barberiaId: string;
  cobroId: string;
  barberoId: string;
  montoCentavos: number;
  culpaBarbero: boolean;
  comisionPerdidaCentavos: number;
  metodo: MetodoCobro;
  nota: string | null;
  registradoPorId: string | null;
  en: Date;
  /** En efectivo: la caja de la que sale (se registra como salida). */
  salida: { cajaId: string; nota: string } | null;
}

export interface RepositorioDevoluciones {
  cobroDeReserva(barberiaId: string, reservaId: string): Promise<CobroDevolvible | null>;
  /** Guarda la devolución y, si sale de la caja, su salida, en una transacción. */
  registrar(devolucion: NuevaDevolucion): Promise<void>;
}
