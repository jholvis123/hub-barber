/** Ventana de 24 h de WhatsApp desde el último mensaje del cliente. */
export const HORAS_VENTANA_WHATSAPP = 24;

/** Margen para no quedar justo en el borde de la ventana mientras se arma y envía el mensaje. */
const MARGEN_MS = 5 * 60_000;

export function dentroDeVentana(ultimoMensajeCliente: Date | null, ahora: Date): boolean {
  if (!ultimoMensajeCliente) return false;
  const limite = ultimoMensajeCliente.getTime() + HORAS_VENTANA_WHATSAPP * 3_600_000 - MARGEN_MS;
  return ahora.getTime() < limite;
}
