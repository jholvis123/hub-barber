import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Meta firma cada webhook con el "App Secret": cabecera X-Hub-Signature-256 = "sha256=<hmac del cuerpo>".
 * Verificarla impide que un tercero nos envíe mensajes falsos (por ejemplo, botones "Cancelar").
 */
export function firmaWebhookValida(cuerpoCrudo: Buffer, cabecera: string | undefined, appSecret: string): boolean {
  if (!cabecera?.startsWith("sha256=")) return false;
  const recibida = Buffer.from(cabecera.slice("sha256=".length), "hex");
  const esperada = createHmac("sha256", appSecret).update(cuerpoCrudo).digest();
  return recibida.length === esperada.length && timingSafeEqual(recibida, esperada);
}
