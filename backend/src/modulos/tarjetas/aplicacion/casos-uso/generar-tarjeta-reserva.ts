import { colorHex } from "../../dominio/objetos-valor/color.js";
import type { DatosTarjetaDto } from "../dto/datos-tarjeta.dto.js";
import type { RenderizadorTarjetas } from "../puertos/renderizador-tarjetas.js";

/** Imagen de confirmación de una reserva, con el diseño de la barbería. */
export class GenerarTarjetaReserva {
  constructor(private readonly renderizador: RenderizadorTarjetas) {}

  ejecutar(datos: DatosTarjetaDto): Promise<Uint8Array> {
    return this.renderizador.renderizar({
      ...datos,
      // Un color de marca mal escrito no rompe la tarjeta: se usa el del tema.
      colorPrimario: colorHex(datos.colorPrimario),
      codigo: datos.codigo.toUpperCase(),
    });
  }
}
