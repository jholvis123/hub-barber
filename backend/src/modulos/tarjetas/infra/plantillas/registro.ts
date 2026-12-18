import { plantillaBase } from "./plantilla-base.js";
import type { PlantillaTarjeta } from "./contrato.js";
import { plantillaEditorial } from "./plantilla-editorial.js";
import { plantillaNocturno } from "./plantilla-nocturno.js";

/** Mismo id que los temas de la web: una barbería con tema "editorial" recibe la tarjeta "editorial". */
const PLANTILLAS: Record<string, PlantillaTarjeta> = {
  [plantillaBase.id]: plantillaBase,
  [plantillaEditorial.id]: plantillaEditorial,
  [plantillaNocturno.id]: plantillaNocturno,
};

export function obtenerPlantilla(temaId: string): PlantillaTarjeta {
  return PLANTILLAS[temaId] ?? plantillaBase;
}

export const idsPlantillas = Object.keys(PLANTILLAS);
