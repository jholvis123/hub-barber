import { extenderTema } from "../contrato";
import { temaBase } from "../base";
import { ElegirBarbero } from "./pasos/ElegirBarbero";
import { Intro } from "./pasos/Intro";
import { tokensEditorial } from "./tokens";

/** Claro y elegante. */
export const temaEditorial = extenderTema(temaBase, {
  id: "editorial",
  nombre: "Editorial",
  tokens: tokensEditorial,
  transicion: "elevar",
  componentes: { Intro, pasos: { barbero: ElegirBarbero } },
});
