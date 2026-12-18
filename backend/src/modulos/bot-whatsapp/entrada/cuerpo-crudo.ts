import type { FastifyRequest } from "fastify";

/** Cuerpo crudo, para verificar la firma de Meta. */
const cuerpos = new WeakMap<FastifyRequest, Buffer>();

export function guardarCuerpoCrudo(peticion: FastifyRequest, cuerpo: Buffer): void {
  cuerpos.set(peticion, cuerpo);
}

export function leerCuerpoCrudo(peticion: FastifyRequest): Buffer | undefined {
  return cuerpos.get(peticion);
}
