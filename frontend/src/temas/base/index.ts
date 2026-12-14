import type { Tema } from "../contrato";
import { transicionBase } from "./animaciones/animaciones";
import { Encabezado } from "./componentes/Encabezado";
import { Fondo } from "./componentes/Fondo";
import { tokensBase } from "./tokens/tokens";
import { Confirmado } from "./pasos/Confirmado";
import { DatosCliente } from "./pasos/DatosCliente";
import { ElegirBarbero } from "./pasos/ElegirBarbero";
import { ElegirHora } from "./pasos/ElegirHora";
import { ElegirServicio } from "./pasos/ElegirServicio";
import { Intro } from "./pasos/Intro";

export const temaBase: Tema = {
  id: "base",
  nombre: "Base",
  tokens: tokensBase,
  transicion: transicionBase,
  componentes: {
    Fondo,
    Intro,
    Encabezado,
    pasos: {
      barbero: ElegirBarbero,
      servicio: ElegirServicio,
      hora: ElegirHora,
      datos: DatosCliente,
      confirmado: Confirmado,
    },
  },
};
