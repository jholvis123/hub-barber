import type { Reloj } from "../../application/compartido/puertos/reloj.js";

export class RelojSistema implements Reloj {
  ahora(): Date {
    return new Date();
  }
}
