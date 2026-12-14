import type { AvisoReserva } from "../../dominio/mensajes/aviso-reserva.js";

/** Imagen PNG de la tarjeta de confirmación, con el diseño (tema) de la barbería. */
export interface GeneradorTarjetas {
  generar(datos: { aviso: AvisoReserva; temaId: string; colorPrimario: string | null }): Promise<Uint8Array>;
}
