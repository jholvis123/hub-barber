/** Cuándo se invitó a cada cliente a seguir las redes de la barbería, y quién pidió no recibir más. */
export interface InvitacionesRedes {
  /**
   * Marca la invitación de ahora si la anterior fue antes de `desde` (o nunca hubo) y el cliente no pidió la baja.
   * Es atómico: dos envíos a la vez solo dejan pasar uno. false = ya se lo invitó hace poco o no quiere recibir más.
   */
  reclamar(barberiaId: string, telefono: string, ahora: Date, desde: Date): Promise<boolean>;
  /** Deshace la marca si el mensaje no se pudo enviar, para que el próximo intento lo vuelva a probar. */
  liberar(barberiaId: string, telefono: string, ahora: Date): Promise<void>;
  /** «No recibir más». false si ese teléfono no es cliente de la barbería. */
  darDeBaja(barberiaId: string, telefono: string, ahora: Date): Promise<boolean>;
}

export interface FiltroRecordatorioRedes {
  /** Quien tiene una cita (no cancelada) desde este instante, sea del mes pasado o próxima, no lo recibe. */
  sinCitaDesde: Date;
  /** Quien ya recibió algo de redes después de esto, tampoco. */
  invitadoAntesDe: Date;
}

export interface ClienteRecordatorio {
  telefono: string;
  nombre: string | null;
}

/** Los clientes del recordatorio mensual: ya vinieron alguna vez, no reservaron el mes pasado ni tienen cita próxima. */
export interface ClientesRecordatorioRedes {
  candidatos(barberiaId: string, filtro: FiltroRecordatorioRedes): Promise<ClienteRecordatorio[]>;
  /** Para el panel: cuántos lo recibirían y cuántos pidieron no recibir más. */
  contar(barberiaId: string, filtro: FiltroRecordatorioRedes): Promise<{ destinatarios: number; bajas: number }>;
}
