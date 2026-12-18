/** Guarda las reglas tal cual; leerlas y validarlas es cosa del dominio. */
export interface RepositorioReglasBarberia {
  /** undefined si la barbería no existe. */
  leer(barberiaId: string): Promise<unknown | undefined>;
  guardar(barberiaId: string, reglas: unknown): Promise<void>;
}
