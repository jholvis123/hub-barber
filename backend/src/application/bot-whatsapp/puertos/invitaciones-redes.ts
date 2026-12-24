/** Cuándo se invitó a cada cliente a seguir las redes de la barbería. */
export interface InvitacionesRedes {
  /**
   * Marca la invitación de ahora si la anterior fue antes de `desde` (o nunca hubo).
   * Es atómico: dos confirmaciones a la vez solo dejan pasar una. false = ya se lo invitó hace poco.
   */
  reclamar(barberiaId: string, telefono: string, ahora: Date, desde: Date): Promise<boolean>;
  /** Deshace la marca si el mensaje no se pudo enviar, para que la próxima cita lo intente de nuevo. */
  liberar(barberiaId: string, telefono: string, ahora: Date): Promise<void>;
}
