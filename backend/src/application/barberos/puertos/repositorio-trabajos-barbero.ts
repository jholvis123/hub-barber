/** Un trabajo guardado: la imagen es la clave en el almacén. */
export interface TrabajoGuardado {
  id: string;
  imagen: string;
  titulo: string | null;
  orden: number;
}

export interface RepositorioTrabajosBarbero {
  /** false si el barbero no es de esa barbería. */
  existeBarbero(barberiaId: string, barberoId: string): Promise<boolean>;
  listar(barberoId: string): Promise<TrabajoGuardado[]>;
  agregar(barberoId: string, trabajo: TrabajoGuardado): Promise<void>;
  quitar(barberoId: string, trabajoId: string): Promise<TrabajoGuardado | null>;
  ordenar(barberoId: string, ids: string[]): Promise<void>;
}
