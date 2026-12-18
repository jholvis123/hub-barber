import type { Reloj } from "../contratos/reloj.js";

export class RelojSistema implements Reloj {
  ahora(): Date {
    return new Date();
  }
}
