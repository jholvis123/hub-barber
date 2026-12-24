import type { RedSocial } from "../../../domain/guion-bot/ficha-bot.js";

/** La tarjeta «Síguenos en redes» de una barbería. */
export interface DatosTarjetaRedesDto {
  nombreBarberia: string;
  /** Color de marca; null = el naranja de la plantilla. */
  colorPrimario: string | null;
  /** Las redes que cargó el dueño, en orden (1 a 3 columnas). */
  redes: RedSocial[];
}
