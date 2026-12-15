/** Datos de la barbería que necesita la mensajería. */
export interface BarberiaMensajeria {
  id: string;
  slug: string;
  nombre: string;
  direccion: string | null;
  zonaHoraria: string;
  /** Número de WhatsApp conectado (id de Meta). Sin él, la barbería no envía mensajes. */
  phoneNumberId: string | null;
  temaId: string;
  colorPrimario: string | null;
}

/** Alguien de la barbería que recibe los avisos de citas por WhatsApp. */
export interface ContactoEquipo {
  rol: "barbero" | "dueno";
  nombre: string | null;
  /** E.164 */
  telefono: string;
}

export interface DirectorioBarberias {
  porPhoneNumberId(phoneNumberId: string): Promise<BarberiaMensajeria | null>;
  porId(barberiaId: string): Promise<BarberiaMensajeria | null>;
  /**
   * Quiénes deben enterarse de una cita: el barbero que la atiende y el dueño, los que tengan WhatsApp.
   * Sin repetidos: si el dueño también es el barbero, aparece una sola vez (como barbero).
   */
  contactosEquipo(barberiaId: string, barberoId: string): Promise<ContactoEquipo[]>;
  /** true si ese teléfono es del dueño o de un barbero activo de la barbería. */
  esDelEquipo(barberiaId: string, telefono: string): Promise<boolean>;
}
