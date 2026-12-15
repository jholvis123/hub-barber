import type { BaseDatos } from "../../../../compartido/infraestructura/base-datos/prisma.js";
import type { BarberoAdminLeido, FilaBarbero, RepositorioBarberosAdmin } from "../../aplicacion/puertos/repositorio-barberos-admin.js";

function seleccion(desde: Date) {
  return {
    id: true,
    nombre: true,
    especialidad: true,
    whatsapp: true,
    activo: true,
    orden: true,
    fotoRetrato: true,
    fotoCuerpo: true,
    servicios: { select: { servicioId: true } },
    _count: {
      select: {
        horarios: true,
        reservas: { where: { inicio: { gte: desde }, estado: { in: ["PENDIENTE" as const, "CONFIRMADA" as const] } } },
      },
    },
  };
}

type Fila = Omit<BarberoAdminLeido, "servicioIds" | "tieneHorario" | "reservasProximas"> & {
  servicios: { servicioId: string }[];
  _count: { horarios: number; reservas: number };
};

const aLeido = ({ servicios, _count, ...b }: Fila): BarberoAdminLeido => ({
  ...b,
  servicioIds: servicios.map((s) => s.servicioId),
  tieneHorario: _count.horarios > 0,
  reservasProximas: _count.reservas,
});

export class RepositorioBarberosAdminPrisma implements RepositorioBarberosAdmin {
  constructor(private readonly db: BaseDatos) {}

  async barberiaExiste(barberiaId: string): Promise<boolean> {
    return (await this.db.barberia.count({ where: { id: barberiaId } })) > 0;
  }

  async idsServicios(barberiaId: string, soloActivos: boolean): Promise<string[]> {
    const filas = await this.db.servicio.findMany({ where: { barberiaId, ...(soloActivos ? { activo: true } : {}) }, select: { id: true } });
    return filas.map((f) => f.id);
  }

  async listar(barberiaId: string, desde: Date): Promise<BarberoAdminLeido[]> {
    const filas = await this.db.barbero.findMany({ where: { barberiaId }, orderBy: [{ orden: "asc" }, { nombre: "asc" }], select: seleccion(desde) });
    return filas.map(aLeido);
  }

  async obtener(barberiaId: string, barberoId: string, desde: Date): Promise<BarberoAdminLeido | null> {
    const fila = await this.db.barbero.findFirst({ where: { id: barberoId, barberiaId }, select: seleccion(desde) });
    return fila ? aLeido(fila) : null;
  }

  async crear(barberiaId: string, datos: FilaBarbero, servicioIds: string[]): Promise<string> {
    return this.db.$transaction(async (tx) => {
      const ultimo = await tx.barbero.aggregate({ where: { barberiaId }, _max: { orden: true } });
      const { id } = await tx.barbero.create({ data: { ...datos, barberiaId, orden: (ultimo._max.orden ?? -1) + 1 }, select: { id: true } });
      await tx.barberoServicio.createMany({ data: servicioIds.map((servicioId) => ({ barberoId: id, servicioId })) });
      return id;
    });
  }

  async actualizar(barberiaId: string, barberoId: string, cambios: Partial<FilaBarbero>): Promise<void> {
    await this.db.barbero.updateMany({ where: { id: barberoId, barberiaId }, data: cambios });
  }

  async asignarServicios(barberoId: string, servicioIds: string[]): Promise<void> {
    await this.db.$transaction([
      this.db.barberoServicio.deleteMany({ where: { barberoId } }),
      this.db.barberoServicio.createMany({ data: servicioIds.map((servicioId) => ({ barberoId, servicioId })) }),
    ]);
  }

  async ordenar(barberiaId: string, ids: string[]): Promise<void> {
    await this.db.$transaction(ids.map((id, orden) => this.db.barbero.updateMany({ where: { id, barberiaId }, data: { orden } })));
  }
}
