import type { BaseDatos } from "../prisma.js";
import type { RepositorioTrabajosBarbero, TrabajoGuardado } from "../../../application/barberos/puertos/repositorio-trabajos-barbero.js";

const CAMPOS = { id: true, imagen: true, titulo: true, orden: true } as const;

export class RepositorioTrabajosBarberoPrisma implements RepositorioTrabajosBarbero {
  constructor(private readonly db: BaseDatos) {}

  async existeBarbero(barberiaId: string, barberoId: string): Promise<boolean> {
    return (await this.db.barbero.count({ where: { id: barberoId, barberiaId } })) > 0;
  }

  listar(barberoId: string): Promise<TrabajoGuardado[]> {
    return this.db.trabajoBarbero.findMany({ where: { barberoId }, orderBy: [{ orden: "asc" }, { creadoEn: "asc" }], select: CAMPOS });
  }

  async agregar(barberoId: string, t: TrabajoGuardado): Promise<void> {
    await this.db.trabajoBarbero.create({ data: { id: t.id, barberoId, imagen: t.imagen, titulo: t.titulo, orden: t.orden } });
  }

  async quitar(barberoId: string, trabajoId: string): Promise<TrabajoGuardado | null> {
    const fila = await this.db.trabajoBarbero.findFirst({ where: { id: trabajoId, barberoId }, select: CAMPOS });
    if (!fila) return null;
    await this.db.trabajoBarbero.delete({ where: { id: trabajoId } });
    return fila;
  }

  async ordenar(barberoId: string, ids: string[]): Promise<void> {
    await this.db.$transaction(ids.map((id, orden) => this.db.trabajoBarbero.updateMany({ where: { id, barberoId }, data: { orden } })));
  }
}
