import { extenderTema } from "../contrato";
import { temaBase } from "../base";
import { Encabezado } from "./componentes/Encabezado";
import { Fondo } from "./componentes/Fondo";
import { Confirmado } from "./pasos/Confirmado";
import { ElegirBarbero } from "./pasos/ElegirBarbero";
import { ElegirServicio } from "./pasos/ElegirServicio";
import { Intro } from "./pasos/Intro";
import { tokensSalon } from "./tokens";

/** Inmersivo: se entra por la fachada y cada persona tiene su perfil a pantalla completa con sus trabajos. */
export const temaSalon = extenderTema(temaBase, {
  id: "salon",
  nombre: "Salón",
  tokens: tokensSalon,
  transicion: "elevar",
  componentes: { Fondo, Intro, Encabezado, pasos: { barbero: ElegirBarbero, servicio: ElegirServicio, confirmado: Confirmado } },
});
