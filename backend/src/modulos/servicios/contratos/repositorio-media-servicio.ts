import type { MediaGuardada } from "../reglas/media-servicio.js";

export interface RepositorioMediaServicio {
  /** undefined si el servicio no es de esa barbería; null si no tiene muestra. */
  obtener(barberiaId: string, servicioId: string): Promise<MediaGuardada | null | undefined>;
  guardar(servicioId: string, media: MediaGuardada | null): Promise<void>;
}
