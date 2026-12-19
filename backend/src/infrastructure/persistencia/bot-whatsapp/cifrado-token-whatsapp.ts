import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export class CifradoTokenWhatsapp {
  constructor(private readonly clave: Buffer, private readonly anterior?: Buffer) {}

  cifrar(token: string, ambito: string) {
    const iv = randomBytes(12);
    const cifrador = createCipheriv("aes-256-gcm", this.clave, iv);
    cifrador.setAAD(Buffer.from(ambito));
    const cifrado = Buffer.concat([cifrador.update(token, "utf8"), cifrador.final()]);
    return ["v1", iv.toString("base64url"), cifrador.getAuthTag().toString("base64url"), cifrado.toString("base64url")].join(".");
  }

  descifrar(valor: string, ambito: string): string {
    const [version, iv, etiqueta, cifrado] = valor.split(".");
    if (version !== "v1" || !iv || !etiqueta || !cifrado) throw new Error("Formato de credencial no válido");
    for (const clave of [this.clave, this.anterior]) {
      if (!clave) continue;
      try {
        const lector = createDecipheriv("aes-256-gcm", clave, Buffer.from(iv, "base64url"), { authTagLength: 16 });
        lector.setAAD(Buffer.from(ambito));
        lector.setAuthTag(Buffer.from(etiqueta, "base64url"));
        return Buffer.concat([lector.update(Buffer.from(cifrado, "base64url")), lector.final()]).toString("utf8");
      } catch { /* Puede pertenecer a la clave anterior durante una rotación. */ }
    }
    throw new Error("No se pudo abrir la credencial de WhatsApp");
  }
}
