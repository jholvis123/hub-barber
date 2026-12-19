import { createHmac, timingSafeEqual } from "node:crypto";

/** Verifica la cabecera X-Hub-Signature-256 de Meta. */
export function firmaWebhookValida(cuerpoCrudo: Buffer, cabecera: string | undefined, appSecret: string): boolean {
  if (!cabecera || !/^sha256=[0-9a-f]{64}$/i.test(cabecera)) return false;
  const recibida = Buffer.from(cabecera.slice("sha256=".length), "hex");
  const esperada = createHmac("sha256", appSecret).update(cuerpoCrudo).digest();
  return timingSafeEqual(recibida, esperada);
}
