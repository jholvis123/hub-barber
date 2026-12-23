/** Ventana de 24 h de WhatsApp desde el último mensaje del cliente. */
export const HORAS_VENTANA_WHATSAPP = 24;

/** Margen para no quedar justo en el borde de la ventana mientras se arma y envía el mensaje. */
const MARGEN_MS = 5 * 60_000;

export function dentroDeVentana(ultimoMensajeCliente: Date | null, ahora: Date): boolean {
  if (!ultimoMensajeCliente) return false;
  const limite = ultimoMensajeCliente.getTime() + HORAS_VENTANA_WHATSAPP * 3_600_000 - MARGEN_MS;
  return ahora.getTime() < limite;
}

/** Solo un rechazo explícito por ventana cerrada permite pasar de un aviso libre a su plantilla. */
export async function enviarDentroDeVentana<T>(ultimo: Date | null, ahora: Date, enviar: () => Promise<T>):
  Promise<{ entregado: true; resultado: T } | { entregado: false }> {
  if (!dentroDeVentana(ultimo, ahora)) return { entregado: false };
  try {
    return { entregado: true, resultado: await enviar() };
  } catch (error) {
    if (!(error instanceof Error && "codigoMeta" in error && error.codigoMeta === 131047)) throw error;
    return { entregado: false };
  }
}
