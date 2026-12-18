import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import type { DatosTarjetaDto } from "../../application/tarjetas/dto/datos-tarjeta.dto.js";
import type { RenderizadorTarjetas } from "../../application/tarjetas/puertos/renderizador-tarjetas.js";
import { obtenerPlantilla } from "./plantillas/registro.js";
import { cargarFuentes } from "./fuentes.js";

/** Dibuja la plantilla como SVG (satori) y la convierte en PNG (resvg). */
export class RenderizadorSatori implements RenderizadorTarjetas {
  async renderizar(datos: DatosTarjetaDto): Promise<Uint8Array> {
    const plantilla = obtenerPlantilla(datos.temaId);
    const acento = datos.colorPrimario ?? plantilla.acento;
    const svg = await satori(plantilla.construir(datos, acento) as Parameters<typeof satori>[0], {
      width: plantilla.ancho,
      height: plantilla.alto,
      fonts: await cargarFuentes(),
    });
    return new Resvg(svg, { fitTo: { mode: "width", value: plantilla.ancho } }).render().asPng();
  }
}
