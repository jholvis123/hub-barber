import { extenderTema } from "../contrato";
import { temaBase } from "../base";
import { transicionNocturno } from "./animaciones";
import { Fondo } from "./componentes/Fondo";
import { Confirmado } from "./pasos/Confirmado";
import { ElegirBarbero } from "./pasos/ElegirBarbero";
import { Intro } from "./pasos/Intro";
import { tokensNocturno } from "./tokens";

/** Oscuro y urbano. */
export const temaNocturno = extenderTema(temaBase, {
  id: "nocturno",
  nombre: "Nocturno",
  tokens: tokensNocturno,
  transicion: transicionNocturno,
  componentes: { Fondo, Intro, pasos: { barbero: ElegirBarbero, confirmado: Confirmado } },
});
