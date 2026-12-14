import { Telefono } from "../../../../compartido/dominio/objetos-valor/telefono.js";
import type { RepositorioClientes } from "../../dominio/repositorios/repositorio-clientes.js";

export interface DatosCliente {
  barberiaId: string;
  telefono: string;
  nombre?: string | null;
}

/** Identifica al cliente por su teléfono (normalizado a +591...) y lo registra si es nuevo. */
export class AsegurarCliente {
  constructor(private readonly clientes: RepositorioClientes) {}

  async ejecutar(datos: DatosCliente): Promise<string> {
    const telefono = Telefono.crear(datos.telefono);
    const nombre = datos.nombre?.trim() ? datos.nombre.trim() : null;
    return this.clientes.asegurar(datos.barberiaId, telefono, nombre);
  }
}
