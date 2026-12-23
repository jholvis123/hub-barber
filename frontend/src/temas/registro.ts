import { temaBase } from "./base";
import type { Tema } from "./contrato";
import { temaEditorial } from "./editorial";
import { temaNocturno } from "./nocturno";
import { temaSalon } from "./salon";

/** Todos los temas disponibles. */
const temas: Record<string, Tema> = {
  [temaBase.id]: temaBase,
  [temaEditorial.id]: temaEditorial,
  [temaNocturno.id]: temaNocturno,
  [temaSalon.id]: temaSalon,
};

export const idsTemas = Object.keys(temas);

/** Tema por id; si no existe, el base (una barbería nunca se queda sin diseño). */
export function obtenerTema(id: string | null | undefined): Tema {
  return (id && temas[id]) || temaBase;
}
