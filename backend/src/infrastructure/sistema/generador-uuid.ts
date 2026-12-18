import { randomUUID } from "node:crypto";
import type { GeneradorId } from "../../application/compartido/puertos/generador-id.js";

export class GeneradorUuid implements GeneradorId {
  nuevo(): string {
    return randomUUID();
  }
}
