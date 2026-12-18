export interface SolicitudHorario {
  barberiaId: string;
  barberoId: string;
  servicioId: string;
  inicio: Date;
  zonaHoraria: string;
}

/**
 * Comprueba que el horario pedido es uno de los que se ofrecen y está libre
 * (dentro del horario laboral, alineado al intervalo, con anticipación suficiente, sin bloqueos).
 */
export interface VerificadorHorario {
  estaDisponible(solicitud: SolicitudHorario): Promise<boolean>;
}
