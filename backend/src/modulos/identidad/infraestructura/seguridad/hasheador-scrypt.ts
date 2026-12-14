import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import type { HasheadorContrasenas } from "../../aplicacion/puertos/hasheador-contrasenas.js";

const derivar = (contrasena: string, sal: Buffer, largo: number, opciones: ScryptOptions) =>
  new Promise<Buffer>((ok, mal) => scrypt(contrasena.normalize("NFKC"), sal, largo, opciones, (e, clave) => (e ? mal(e) : ok(clave))));

/**
 * scrypt (incluido en Node, sin dependencias nativas): lento a propósito y costoso en memoria,
 * para que probar millones de contraseñas sea impráctico. Formato: scrypt$N$r$p$sal$hash (base64).
 */
export class HasheadorScrypt implements HasheadorContrasenas {
  constructor(private readonly parametros = { N: 2 ** 15, r: 8, p: 1 }) {}

  async hashear(contrasena: string): Promise<string> {
    const { N, r, p } = this.parametros;
    const sal = randomBytes(16);
    const clave = await derivar(contrasena, sal, 32, { N, r, p, maxmem: 256 * N * r });
    return ["scrypt", N, r, p, sal.toString("base64"), clave.toString("base64")].join("$");
  }

  async verificar(contrasena: string, hash: string): Promise<boolean> {
    const [algoritmo, n, r, p, sal, esperado] = hash.split("$");
    if (algoritmo !== "scrypt" || !sal || !esperado) return false;
    const N = Number(n);
    const R = Number(r);
    const P = Number(p);
    if (![N, R, P].every(Number.isInteger) || N > 2 ** 20) return false;
    const objetivo = Buffer.from(esperado, "base64");
    try {
      const clave = await derivar(contrasena, Buffer.from(sal, "base64"), objetivo.length, { N, r: R, p: P, maxmem: 256 * N * R });
      return timingSafeEqual(clave, objetivo);
    } catch {
      return false;
    }
  }
}
