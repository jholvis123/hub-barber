import type { BaseDatos } from "../prisma.js";
import type { RepositorioMediaServicio } from "../../../application/servicios/puertos/repositorio-media-servicio.js";
import { esTipoMedia, type MediaGuardada } from "../../../domain/servicios/media-servicio.js";

export class RepositorioMediaServicioPrisma implements RepositorioMediaServicio {
  constructor(private readonly db: BaseDatos) {}

  async obtener(barberiaId: string, servicioId: string): Promise<MediaGuardada | null | undefined> {
    const fila = await this.db.servicio.findFirst({
      where: { id: servicioId, barberiaId },
      select: { mediaTipo: true, mediaClave: true, mediaPortada: true },
    });
    if (!fila) return undefined;
    return leerMedia(fila);
  }

  async guardar(servicioId: string, media: MediaGuardada | null): Promise<void> {
    await this.db.servicio.update({
      where: { id: servicioId },
      data: { mediaTipo: media?.tipo ?? null, mediaClave: media?.clave ?? null, mediaPortada: media?.portada ?? null },
    });
  }
}

/** Columnas de la fila -> muestra, o null si no tiene. */
export function leerMedia(f: { mediaTipo: string | null; mediaClave: string | null; mediaPortada: string | null }): MediaGuardada | null {
  if (!f.mediaTipo || !f.mediaClave || !esTipoMedia(f.mediaTipo)) return null;
  return { tipo: f.mediaTipo, clave: f.mediaClave, portada: f.mediaPortada };
}
