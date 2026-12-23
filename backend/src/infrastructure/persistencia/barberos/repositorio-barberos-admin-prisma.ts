import type { BaseDatos } from "../prisma.js";
import type { AcuerdoInicial, BarberoAdminLeido, FilaBarbero, RepositorioBarberosAdmin } from "../../../application/barberos/puertos/repositorio-barberos-admin.js";
import { ErrorConflicto, ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";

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
        acuerdos: true,
        reservas: { where: { inicio: { gte: desde }, estado: { in: ["PENDIENTE" as const, "CONFIRMADA" as const] } } },
      },
    },
  };
}

type Fila = Omit<BarberoAdminLeido, "servicioIds" | "tieneHorario" | "tieneAcuerdo" | "reservasProximas"> & {
  servicios: { servicioId: string }[];
  _count: { horarios: number; acuerdos: number; reservas: number };
};

const aLeido = ({ servicios, _count, ...b }: Fila): BarberoAdminLeido => ({
  ...b,
  servicioIds: servicios.map((s) => s.servicioId),
  tieneHorario: _count.horarios > 0,
  tieneAcuerdo: _count.acuerdos > 0,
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

  async crear(barberiaId: string, datos: FilaBarbero, servicioIds: string[], inicial: AcuerdoInicial): Promise<string> {
    return this.db.$transaction(async (tx) => {
      const ultimo = await tx.barbero.aggregate({ where: { barberiaId }, _max: { orden: true } });
      const { id } = await tx.barbero.create({ data: { ...datos, barberiaId, orden: (ultimo._max.orden ?? -1) + 1 }, select: { id: true } });
      await tx.barberoServicio.createMany({ data: servicioIds.map((servicioId) => ({ barberoId: id, servicioId })) });
      const { acuerdo } = inicial;
      await tx.acuerdoPago.create({
        data: {
          barberiaId,
          barberoId: id,
          modalidad: acuerdo.modalidad,
          sueldoCentavos: acuerdo.sueldoCentavos,
          porcentaje: acuerdo.porcentaje,
          porcentajes: acuerdo.porcentajes,
          desde: inicial.desde,
          creadoPorId: inicial.creadoPorId,
        },
      });
      return id;
    });
  }

  async actualizar(barberiaId: string, barberoId: string, cambios: Partial<FilaBarbero>): Promise<void> {
    await this.db.barbero.updateMany({ where: { id: barberoId, barberiaId }, data: cambios });
  }

  async eliminar(barberiaId: string, barberoId: string): Promise<string[]> {
    return this.db.$transaction(async (tx) => {
      // Bloquea la ficha antes de comprobar el historial, incluso relaciones que la BD quitaría en cascada.
      const [barbero] = await tx.$queryRaw<{ activo: boolean; fotoRetrato: string | null; fotoCuerpo: string | null }[]>`
        SELECT activo, foto_retrato AS "fotoRetrato", foto_cuerpo AS "fotoCuerpo"
        FROM barberos WHERE id = ${barberoId}::uuid AND barberia_id = ${barberiaId}::uuid FOR UPDATE`;
      if (!barbero) throw new ErrorNoEncontrado("El barbero no existe");
      if (barbero.activo) throw new ErrorConflicto("Desactiva al barbero antes de eliminarlo.");
      const referencias = await tx.barbero.findFirst({
        where: { id: barberoId, OR: [
          { reservas: { some: {} } }, { cobros: { some: {} } }, { salidas: { some: {} } },
          { liquidaciones: { some: {} } }, { devoluciones: { some: {} } },
        ] }, select: { id: true },
      });
      const traspaso = await tx.traspasoCitas.findFirst({
        where: { barberiaId, OR: [{ barberoOrigenId: barberoId }, { barberoDestinoId: barberoId }] }, select: { id: true },
      });
      const propuesta = await tx.propuestaReubicacion.findFirst({
        where: { barberiaId, OR: [{ barberoOriginalId: barberoId }, { barberoPropuestoId: barberoId }] }, select: { id: true },
      });
      if (referencias || traspaso || propuesta) {
        throw new ErrorConflicto("Este barbero tiene historial de citas, traspasos o pagos. Déjalo desactivado para conservarlo.");
      }
      const trabajos = await tx.trabajoBarbero.findMany({ where: { barberoId }, select: { imagen: true } });
      await tx.barbero.delete({ where: { id: barberoId } });
      return [barbero.fotoRetrato, barbero.fotoCuerpo, ...trabajos.map((t) => t.imagen)].filter((clave): clave is string => !!clave);
    });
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
