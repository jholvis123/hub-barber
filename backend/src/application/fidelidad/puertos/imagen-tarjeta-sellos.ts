/** Lo que se dibuja en la imagen de la tarjeta de sellos. Sin nombre ni teléfono del cliente: eso va en el texto. */
export interface DatosImagenSellos {
  barberia: string;
  sellos: number;
  meta: number;
  premio: string;
  premioListo: boolean;
}

/** Dibuja la tarjeta de sellos como imagen PNG. */
export type DibujarTarjetaSellos = (datos: DatosImagenSellos) => Promise<Uint8Array>;
