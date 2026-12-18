/**
 * Regla de WhatsApp: se puede escribir libremente a un cliente solo hasta 24 h después de su
 * último mensaje. Pasado eso, únicamente con plantillas aprobadas por Meta.
 */
export const HORAS_VENTANA_WHATSAPP = 24;

/** Margen para no quedar justo en el borde de la ventana mientras se arma y envía el mensaje. */
const MARGEN_MS = 5 * 60_000;

export function dentroDeVentana(ultimoMensajeCliente: Date | null, ahora: Date): boolean {
  if (!ultimoMensajeCliente) return false;
  const limite = ultimoMensajeCliente.getTime() + HORAS_VENTANA_WHATSAPP * 3_600_000 - MARGEN_MS;
  return ahora.getTime() < limite;
}
