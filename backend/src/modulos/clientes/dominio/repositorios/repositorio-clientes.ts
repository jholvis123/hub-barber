import type { Telefono } from "../../../../compartido/dominio/objetos-valor/telefono.js";

export interface RepositorioClientes {
  /**
   * Devuelve el id del cliente con ese teléfono en la barbería; si no existe lo crea.
   * Si llega un nombre y el cliente no tenía, lo guarda (no pisa un nombre existente).
   */
  asegurar(barberiaId: string, telefono: Telefono, nombre: string | null): Promise<string>;
}
