import type { FastifyRequest } from "fastify";

/** Bytes exactos del cuerpo recibido: la firma de Meta se calcula sobre ellos, no sobre el JSON ya leído. */
const cuerpos = new WeakMap<FastifyRequest, Buffer>();

export function guardarCuerpoCrudo(peticion: FastifyRequest, cuerpo: Buffer): void {
  cuerpos.set(peticion, cuerpo);
}

export function leerCuerpoCrudo(peticion: FastifyRequest): Buffer | undefined {
  return cuerpos.get(peticion);
}
