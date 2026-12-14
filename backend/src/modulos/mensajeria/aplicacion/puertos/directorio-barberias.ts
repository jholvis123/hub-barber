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

export interface DirectorioBarberias {
  porPhoneNumberId(phoneNumberId: string): Promise<BarberiaMensajeria | null>;
  porId(barberiaId: string): Promise<BarberiaMensajeria | null>;
}
