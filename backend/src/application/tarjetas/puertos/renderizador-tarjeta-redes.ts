import type { DatosTarjetaRedesDto } from "../dto/datos-tarjeta-redes.dto.js";

export interface RenderizadorTarjetaRedes {
  /** Devuelve la imagen PNG de la tarjeta «Síguenos en redes». */
  renderizarRedes(datos: DatosTarjetaRedesDto): Promise<Uint8Array>;
}
