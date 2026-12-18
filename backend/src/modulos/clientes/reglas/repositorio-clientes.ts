import type { Telefono } from "../../../compartido/reglas/telefono.js";

export interface RepositorioClientes {
  /** Devuelve el id del cliente con ese teléfono en la barbería; si no existe lo crea. */
  asegurar(barberiaId: string, telefono: Telefono, nombre: string | null): Promise<string>;
}
