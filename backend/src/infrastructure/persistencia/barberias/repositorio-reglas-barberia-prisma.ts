import type { RepositorioReglasBarberia } from "../../../application/barberias/puertos/repositorio-reglas-barberia.js";
import type { BaseDatos } from "../prisma.js";

export class RepositorioReglasBarberiaPrisma implements RepositorioReglasBarberia {
  constructor(private readonly db: BaseDatos) {}

  async leer(barberiaId: string): Promise<unknown | undefined> {
    const fila = await this.db.barberia.findUnique({ where: { id: barberiaId }, select: { reglas: true } });
    return fila ? fila.reglas : undefined;
  }

  async guardar(barberiaId: string, reglas: unknown): Promise<void> {
    await this.db.barberia.update({ where: { id: barberiaId }, data: { reglas: JSON.parse(JSON.stringify(reglas)) } });
  }
}
