/** Enlace que abre el chat de WhatsApp con ese número: "+591 7123-4567" -> https://wa.me/59171234567 */
export function enlaceChat(numero: string): string | null {
  const digitos = numero.replace(/\D/g, "");
  return digitos.length >= 8 ? `https://wa.me/${digitos}` : null;
}
