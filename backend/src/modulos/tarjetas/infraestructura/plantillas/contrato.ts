import type { DatosTarjetaDto } from "../../aplicacion/dto/datos-tarjeta.dto.js";
import type { NodoTarjeta } from "../generador/nodo.js";

/**
 * Un diseño de tarjeta. Para crear uno nuevo: copiar una carpeta de plantillas/,
 * cambiar colores y disposición, y registrarlo en registro.ts con el mismo id que el tema de la web.
 */
export interface PlantillaTarjeta {
  id: string;
  ancho: number;
  alto: number;
  /** Acento por defecto, si la barbería no definió color de marca. */
  acento: string;
  construir(datos: DatosTarjetaDto, acento: string): NodoTarjeta;
}

/** Medidas recomendadas para WhatsApp (4:5, se ve grande en el chat sin recortarse). */
export const ANCHO_TARJETA = 1080;
export const ALTO_TARJETA = 1350;
