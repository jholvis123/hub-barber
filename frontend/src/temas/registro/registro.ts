import { temaBase } from "../base";
import type { Tema } from "../contrato";
import { temaEditorial } from "../editorial";
import { temaNocturno } from "../nocturno";

/** Todos los temas disponibles. Un tema nuevo se agrega aquí con su id. */
const temas: Record<string, Tema> = {
  [temaBase.id]: temaBase,
  [temaEditorial.id]: temaEditorial,
  [temaNocturno.id]: temaNocturno,
};

export const idsTemas = Object.keys(temas);

/** Tema por id; si no existe, el base (una barbería nunca se queda sin diseño). */
export function obtenerTema(id: string | null | undefined): Tema {
  return (id && temas[id]) || temaBase;
}
