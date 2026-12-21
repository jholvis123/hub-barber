import type { BaseDatos } from "../prisma.js";
import { leerMedia } from "./repositorio-media-servicio-prisma.js";
import type { FilaServicio, RepositorioServiciosAdmin, ServicioAdminLeido } from "../../../application/servicios/puertos/repositorio-servicios-admin.js";

const SELECCION = {
  id: true,
  nombre: true,
  descripcion: true,
  precioCentavos: true,
  duracionMin: true,
  comisionPorcentaje: true,
  orden: true,
  activo: true,
  mediaTipo: true,
  mediaClave: true,
  mediaPortada: true,
  _count: { select: { barberos: { where: { barbero: { activo: true } } } } },
} as const;

type Fila = { _count: { barberos: number }; mediaTipo: string | null; mediaClave: string | null; mediaPortada: string | null } & Omit<
  ServicioAdminLeido,
  "barberosActivos" | "media"
>;
const aLeido = ({ _count, mediaTipo, mediaClave, mediaPortada, ...s }: Fila): ServicioAdminLeido => ({
  ...s,
  barberosActivos: _count.barberos,
  media: leerMedia({ mediaTipo, mediaClave, mediaPortada }),
});

export class RepositorioServiciosAdminPrisma implements RepositorioServiciosAdmin {
  constructor(private readonly db: BaseDatos) {}

  datosBarberia(barberiaId: string) {
    return this.db.barberia.findUnique({ where: { id: barberiaId }, select: { moneda: true } });
  }

  async listar(barberiaId: string): Promise<ServicioAdminLeido[]> {
    const filas = await this.db.servicio.findMany({ where: { barberiaId }, orderBy: [{ orden: "asc" }, { nombre: "asc" }], select: SELECCION });
    return filas.map(aLeido);
  }

  async obtener(barberiaId: string, servicioId: string): Promise<ServicioAdminLeido | null> {
    const fila = await this.db.servicio.findFirst({ where: { id: servicioId, barberiaId }, select: SELECCION });
    return fila ? aLeido(fila) : null;
  }

  async crear(barberiaId: string, datos: FilaServicio, asignarATodos: boolean): Promise<string> {
    return this.db.$transaction(async (tx) => {
      const ultimo = await tx.servicio.aggregate({ where: { barberiaId }, _max: { orden: true } });
      const { id } = await tx.servicio.create({ data: { ...datos, barberiaId, orden: (ultimo._max.orden ?? -1) + 1 }, select: { id: true } });
      if (asignarATodos) {
        const barberos = await tx.barbero.findMany({ where: { barberiaId, activo: true }, select: { id: true } });
        await tx.barberoServicio.createMany({ data: barberos.map((b) => ({ barberoId: b.id, servicioId: id })) });
      }
      return id;
    });
  }

  async actualizar(barberiaId: string, servicioId: string, cambios: Partial<FilaServicio>): Promise<void> {
    await this.db.servicio.updateMany({ where: { id: servicioId, barberiaId }, data: cambios });
  }

  async ordenar(barberiaId: string, ids: string[]): Promise<void> {
    await this.db.$transaction(ids.map((id, orden) => this.db.servicio.updateMany({ where: { id, barberiaId }, data: { orden } })));
  }
}
