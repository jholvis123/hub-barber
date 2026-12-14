/**
 * Enlaces firmados: permiten actuar sin cuenta ni contraseña, pero solo a quien recibió el enlace.
 *
 * - Invitación: el bot de WhatsApp la envía a quien escribió. Prueba que ese teléfono es suyo.
 * - Gestión: se entrega al crear una reserva. Permite confirmarla o cancelarla desde la web.
 *
 * Leer un enlace inválido, vencido o de otro propósito devuelve null (nunca lanza).
 */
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
