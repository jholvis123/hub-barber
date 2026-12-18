import type { DatosTarjetaDto } from "../dto/datos-tarjeta.dto.js";

export interface RenderizadorTarjetas {
  /** Devuelve la imagen PNG. */
  renderizar(datos: DatosTarjetaDto): Promise<Uint8Array>;
}
