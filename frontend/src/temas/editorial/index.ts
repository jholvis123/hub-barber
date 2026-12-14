import { extenderTema } from "../contrato";
import { temaBase } from "../base";
import { ElegirBarbero } from "./pasos/ElegirBarbero";
import { Intro } from "./pasos/Intro";
import { tokensEditorial } from "./tokens/tokens";

/** Claro y elegante. Hereda todo del base y cambia colores, tipografía, intro y selección de barbero. */
export const temaEditorial = extenderTema(temaBase, {
  id: "editorial",
  nombre: "Editorial",
  tokens: tokensEditorial,
  transicion: "elevar",
  componentes: { Intro, pasos: { barbero: ElegirBarbero } },
});
