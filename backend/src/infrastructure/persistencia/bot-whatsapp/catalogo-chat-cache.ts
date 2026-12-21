import type { ObtenerBarberiaPublica } from "../../../application/barberias/casos/obtener-barberia-publica.js";
import type { BarberiaPublicaDto } from "../../../application/barberias/dto/barberia-publica.dto.js";

export class CatalogoChatCache {
  private readonly datos = new Map<string, { revision: bigint; slug: string; carga: Promise<BarberiaPublicaDto> }>();

  constructor(private readonly origen: Pick<ObtenerBarberiaPublica, "ejecutar">) {}

  ejecutar(slug: string, barberiaId: string, revision?: bigint) {
    if (revision === undefined) return this.origen.ejecutar(slug);
    const previa = this.datos.get(barberiaId);
    if (previa?.revision === revision && previa.slug === slug) return previa.carga;

    const carga = this.origen.ejecutar(slug).then((catalogo) => {
      if (catalogo.id !== barberiaId && this.datos.get(barberiaId)?.carga === carga) this.datos.delete(barberiaId);
      return catalogo; // El caso de uso también verifica el tenant antes de utilizarlo.
    }).catch((error: unknown) => {
      if (this.datos.get(barberiaId)?.carga === carga) this.datos.delete(barberiaId);
      throw error;
    });
    this.datos.delete(barberiaId);
    if (this.datos.size >= 256) this.datos.delete(this.datos.keys().next().value!);
    this.datos.set(barberiaId, { slug, revision, carga });
    return carga;
  }
}
