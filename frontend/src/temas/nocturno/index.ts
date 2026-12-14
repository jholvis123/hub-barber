import { extenderTema } from "../contrato";
import { temaBase } from "../base";
import { transicionNocturno } from "./animaciones/animaciones";
import { Fondo } from "./componentes/Fondo";
import { Confirmado } from "./pasos/Confirmado";
import { ElegirBarbero } from "./pasos/ElegirBarbero";
import { Intro } from "./pasos/Intro";
import { tokensNocturno } from "./tokens/tokens";

/** Oscuro y urbano. Hereda del base y cambia fondo, intro, selección de barbero y confirmación. */
export const temaNocturno = extenderTema(temaBase, {
  id: "nocturno",
  nombre: "Nocturno",
  tokens: tokensNocturno,
  transicion: transicionNocturno,
  componentes: { Fondo, Intro, pasos: { barbero: ElegirBarbero, confirmado: Confirmado } },
});
