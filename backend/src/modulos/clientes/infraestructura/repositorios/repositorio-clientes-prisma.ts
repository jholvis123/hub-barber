import type { Telefono } from "../../../../compartido/dominio/objetos-valor/telefono.js";
import type { BaseDatos } from "../../../../compartido/infraestructura/base-datos/prisma.js";
import type { RepositorioClientes } from "../../dominio/repositorios/repositorio-clientes.js";

export class RepositorioClientesPrisma implements RepositorioClientes {
  constructor(private readonly db: BaseDatos) {}

  async asegurar(barberiaId: string, telefono: Telefono, nombre: string | null): Promise<string> {
    const clave = { barberiaId_telefono: { barberiaId, telefono: telefono.valor } };
    // upsert es atómico: dos reservas simultáneas del mismo cliente nuevo no lo duplican.
    const cliente = await this.db.cliente.upsert({
      where: clave,
      create: { barberiaId, telefono: telefono.valor, nombre },
      update: {},
      select: { id: true, nombre: true },
    });
    if (nombre && !cliente.nombre) {
      await this.db.cliente.update({ where: { id: cliente.id }, data: { nombre } });
    }
    return cliente.id;
  }
}
