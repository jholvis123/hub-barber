/** Tarjeta de sellos de un cliente (null en los casos de uso si la barbería la tiene apagada). */
export interface TarjetaSellosDto {
  sellos: number;
  meta: number;
  faltan: number;
  premio: string;
  premioListo: boolean;
  /** Premios ya usados. */
  canjes: number;
  /** Nunca sumó un sello: es su primera visita con tarjeta. */
  nueva: boolean;
  /** Se pierden tras 6 meses sin volver. */
  vencen: boolean;
}
