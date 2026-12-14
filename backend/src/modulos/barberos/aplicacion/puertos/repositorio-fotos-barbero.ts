import type { TipoFoto } from "../../dominio/objetos-valor/tipo-foto.js";

/** Claves de archivo de las fotos de un barbero (null = sin foto). */
export type FotosBarbero = Record<TipoFoto, string | null>;

export interface RepositorioFotosBarbero {
  /** null si el barbero no existe en esa barbería. */
  obtener(barberiaId: string, barberoId: string): Promise<FotosBarbero | null>;
  guardar(barberoId: string, tipo: TipoFoto, clave: string | null): Promise<void>;
}
