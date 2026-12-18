export interface SolicitudHorario {
  barberiaId: string;
  barberoId: string;
  servicioId: string;
  inicio: Date;
  zonaHoraria: string;
}

/** Comprueba que el horario pedido se ofrece y está libre. */
export interface VerificadorHorario {
  estaDisponible(solicitud: SolicitudHorario): Promise<boolean>;
}
