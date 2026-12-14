import { createHash } from "node:crypto";
import { EncryptJWT, jwtDecrypt, type JWTPayload } from "jose";
import type { DatosGestion, DatosInvitacion, FirmadorEnlaces } from "../../aplicacion/puertos/firmador-enlaces.js";

const EMISOR = "bar";
type Proposito = "invitacion" | "gestion";

export interface DuracionesEnlaces {
  /** Formato de jose: "24h", "60d"... */
  invitacion: string;
  gestion: string;
}

/**
 * Enlaces cifrados y firmados (JWE "dir" + A256GCM): nadie puede leerlos ni alterarlos.
 * Cifrar importa porque la invitación lleva el teléfono del cliente y viaja en una URL.
 */
export class FirmadorEnlacesJose implements FirmadorEnlaces {
  private readonly clave: Uint8Array;

  constructor(
    secreto: string,
    private readonly duraciones: DuracionesEnlaces = { invitacion: "24h", gestion: "60d" },
  ) {
    // A256GCM pide una clave de 32 bytes exactos: se deriva del secreto.
    this.clave = createHash("sha256").update(secreto, "utf8").digest();
  }

  firmarInvitacion(d: DatosInvitacion): Promise<string> {
    return this.firmar("invitacion", { b: d.barberiaId, t: d.telefono, n: d.nombre }, this.duraciones.invitacion);
  }

  async leerInvitacion(token: string): Promise<DatosInvitacion | null> {
    const p = await this.leer(token, "invitacion");
    if (!p || typeof p.b !== "string" || typeof p.t !== "string") return null;
    return { barberiaId: p.b, telefono: p.t, nombre: typeof p.n === "string" ? p.n : null };
  }

  firmarGestion(d: DatosGestion): Promise<string> {
    return this.firmar("gestion", { b: d.barberiaId, r: d.reservaId }, this.duraciones.gestion);
  }

  async leerGestion(token: string): Promise<DatosGestion | null> {
    const p = await this.leer(token, "gestion");
    if (!p || typeof p.b !== "string" || typeof p.r !== "string") return null;
    return { barberiaId: p.b, reservaId: p.r };
  }

  private firmar(proposito: Proposito, datos: JWTPayload, duracion: string): Promise<string> {
    return new EncryptJWT(datos)
      .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
      .setIssuer(EMISOR)
      .setAudience(proposito)
      .setIssuedAt()
      .setExpirationTime(duracion)
      .encrypt(this.clave);
  }

  private async leer(token: string, proposito: Proposito): Promise<JWTPayload | null> {
    try {
      const { payload } = await jwtDecrypt(token, this.clave, {
        issuer: EMISOR,
        audience: proposito,
        keyManagementAlgorithms: ["dir"],
        contentEncryptionAlgorithms: ["A256GCM"],
      });
      return payload;
    } catch {
      return null;
    }
  }
}
