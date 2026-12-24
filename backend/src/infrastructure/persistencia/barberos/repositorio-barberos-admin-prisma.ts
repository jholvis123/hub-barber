import type { BaseDatos } from "../prisma.js";
import type { AcuerdoInicial, BarberoAdminLeido, FilaBarbero, RepositorioBarberosAdmin } from "../../../application/barberos/puertos/repositorio-barberos-admin.js";
import type { ResultadoEliminacion } from "../../../application/compartido/dto/resultado-eliminacion.js";
import { ErrorConflicto } from "../../../domain/compartido/error-dominio.js";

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
    const filas = await this.db.servicio.findMany({ where: { barberiaId, eliminadoEn: null, ...(soloActivos ? { activo: true } : {}) }, select: { id: true } });
    return filas.map((f) => f.id);
  }

  async listar(barberiaId: string, desde: Date): Promise<BarberoAdminLeido[]> {
    const filas = await this.db.barbero.findMany({ where: { barberiaId, eliminadoEn: null }, orderBy: [{ orden: "asc" }, { nombre: "asc" }], select: seleccion(desde) });
    return filas.map(aLeido);
  }

  async obtener(barberiaId: string, barberoId: string, desde: Date): Promise<BarberoAdminLeido | null> {
    const fila = await this.db.barbero.findFirst({ where: { id: barberoId, barberiaId, eliminadoEn: null }, select: seleccion(desde) });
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
    await this.db.$transaction(async (tx) => {
      // La fecha de baja se anota solo al pasar de activo a inactivo (no se pisa si ya lo estaba); al reactivarlo se borra.
      if (cambios.activo === false) await tx.barbero.updateMany({ where: { id: barberoId, barberiaId, activo: true }, data: { inactivoDesde: new Date() } });
      await tx.barbero.updateMany({ where: { id: barberoId, barberiaId }, data: { ...cambios, ...(cambios.activo === true ? { inactivoDesde: null } : {}) } });
    });
  }

  async eliminar(barberiaId: string, barberoId: string): Promise<{ resultado: ResultadoEliminacion; claves: string[] } | null> {
    return this.db.$transaction(async (tx) => {
      // Bloquea la ficha antes de comprobar el historial, incluso relaciones que la BD quitaría en cascada.
      const [barbero] = await tx.$queryRaw<{ fotoRetrato: string | null; fotoCuerpo: string | null }[]>`
        SELECT foto_retrato AS "fotoRetrato", foto_cuerpo AS "fotoCuerpo"
        FROM barberos WHERE id = ${barberoId}::uuid AND barberia_id = ${barberiaId}::uuid AND eliminado_en IS NULL FOR UPDATE`;
      if (!barbero) return null;
      const proximas = await tx.reserva.count({ where: { barberoId, inicio: { gte: new Date() }, estado: { in: ["PENDIENTE", "CONFIRMADA"] } } });
      if (proximas > 0) {
        throw new ErrorConflicto(`Tiene ${proximas === 1 ? "1 cita próxima" : `${proximas} citas próximas`}: pásalas a otro barbero o cancélalas antes de eliminarlo.`);
      }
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
      const trabajos = await tx.trabajoBarbero.findMany({ where: { barberoId }, select: { imagen: true } });
      const claves = [barbero.fotoRetrato, barbero.fotoCuerpo, ...trabajos.map((t) => t.imagen)].filter((clave): clave is string => !!clave);
      if (referencias || traspaso || propuesta) {
        // Con historial se archiva: sus citas y pagos siguen nombrándolo, pero ya no atiende ni entra al panel.
        await tx.barberoServicio.deleteMany({ where: { barberoId } });
        await tx.trabajoBarbero.deleteMany({ where: { barberoId } });
        await tx.administrador.updateMany({ where: { barberoId }, data: { activo: false, versionAcceso: { increment: 1 } } });
        await tx.barbero.updateMany({ where: { id: barberoId, inactivoDesde: null }, data: { inactivoDesde: new Date() } });
        await tx.barbero.update({ where: { id: barberoId }, data: {
          activo: false, eliminadoEn: new Date(), fotoRetrato: null, fotoCuerpo: null,
        } });
        return { resultado: "archivado" as const, claves };
      }
      await tx.barbero.delete({ where: { id: barberoId } });
      return { resultado: "eliminado" as const, claves };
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
