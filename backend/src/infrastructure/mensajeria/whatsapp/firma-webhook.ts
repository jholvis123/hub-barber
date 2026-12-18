import { createHmac, timingSafeEqual } from "node:crypto";

/** Verifica la cabecera X-Hub-Signature-256 de Meta. */
export function firmaWebhookValida(cuerpoCrudo: Buffer, cabecera: string | undefined, appSecret: string): boolean {
  if (!cabecera?.startsWith("sha256=")) return false;
  const recibida = Buffer.from(cabecera.slice("sha256=".length), "hex");
  const esperada = createHmac("sha256", appSecret).update(cuerpoCrudo).digest();
  return recibida.length === esperada.length && timingSafeEqual(recibida, esperada);
}
