import { createHash, createHmac, randomBytes } from "node:crypto";
import type { CodigosPrivacidad } from "../../application/privacidad/puertos/solicitudes-privacidad.js";

export class CodigosPrivacidadNode implements CodigosPrivacidad {
  constructor(private readonly secreto: string) {}

  generar() {
    return randomBytes(32).toString("base64url");
  }

  huella(codigo: string) {
    return createHash("sha256").update(codigo).digest("hex");
  }

  claveLimite(ambito: string, valor: string) {
    return createHmac("sha256", this.secreto).update(JSON.stringify(["privacidad", ambito, valor])).digest("hex");
  }
}
