import type { Reloj } from "../../aplicacion/puertos/reloj.js";

export class RelojSistema implements Reloj {
  ahora(): Date {
    return new Date();
  }
}
