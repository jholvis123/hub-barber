import type { SaldoSellos, TipoMovimientoSello } from "../../../domain/fidelidad/tarjeta-sellos.js";

export interface NuevoMovimientoSello {
  barberiaId: string;
  clienteId: string;
  tipo: TipoMovimientoSello;
  cantidad: number;
  reservaId: string | null;
  registradoPorId: string | null;
  creadoEn: Date;
}

export interface ClienteTarjeta {
  id: string;
  nombre: string | null;
  /** E.164 */
  telefono: string;
}

/** Movimientos de las tarjetas de sellos. */
export interface RepositorioSellos {
  saldo(barberiaId: string, clienteId: string): Promise<SaldoSellos>;
  /** Saldos de varios clientes a la vez (lista del panel). Los que no tienen movimientos no aparecen. */
  saldos(barberiaId: string, clienteIds: string[]): Promise<Map<string, SaldoSellos>>;
  /**
   * Guarda los movimientos juntos (todos o ninguno).
   * false si la cita ya había movido la tarjeta: una cita suma o canjea una sola vez.
   */
  registrar(movimientos: NuevoMovimientoSello[]): Promise<boolean>;
  cliente(barberiaId: string, clienteId: string): Promise<ClienteTarjeta | null>;
  clientePorTelefono(barberiaId: string, telefono: string): Promise<ClienteTarjeta | null>;
  clienteDeReserva(barberiaId: string, reservaId: string): Promise<ClienteTarjeta | null>;
}
