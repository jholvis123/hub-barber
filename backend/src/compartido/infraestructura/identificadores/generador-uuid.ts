import { randomUUID } from "node:crypto";
import type { GeneradorId } from "../../aplicacion/puertos/generador-id.js";

export class GeneradorUuid implements GeneradorId {
  nuevo(): string {
    return randomUUID();
  }
}
