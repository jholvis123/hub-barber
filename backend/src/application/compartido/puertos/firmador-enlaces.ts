/** Enlaces firmados para actuar sin cuenta. */
export interface DatosInvitacion {
  barberiaId: string;
  /** E.164, ej. "+59171234567". */
  telefono: string;
  nombre: string | null;
}

export interface DatosGestion {
  barberiaId: string;
  reservaId: string;
}

export interface FirmadorEnlaces {
  firmarInvitacion(datos: DatosInvitacion): Promise<string>;
  leerInvitacion(token: string): Promise<DatosInvitacion | null>;
  firmarGestion(datos: DatosGestion): Promise<string>;
  leerGestion(token: string): Promise<DatosGestion | null>;
}
