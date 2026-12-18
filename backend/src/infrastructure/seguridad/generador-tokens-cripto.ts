import { createHash, randomBytes } from "node:crypto";
import type { GeneradorTokens } from "../../application/sesiones/puertos/generador-tokens.js";

/** 256 bits aleatorios. Si alguien roba la tabla de sesiones, los hashes no le sirven para entrar. */
export class GeneradorTokensCripto implements GeneradorTokens {
  nuevo(): string {
    return randomBytes(32).toString("base64url");
  }

  hash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }
}
