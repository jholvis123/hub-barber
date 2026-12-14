import type { BaseDatos } from "../../../../compartido/infraestructura/base-datos/prisma.js";
import type { BloqueoLeido, RepositorioHorariosAdmin } from "../../aplicacion/puertos/repositorio-horarios-admin.js";
import type { FranjaSemanal } from "../../dominio/objetos-valor/horario-semanal.js";

export class RepositorioHorariosAdminPrisma implements RepositorioHorariosAdmin {
  constructor(private readonly db: BaseDatos) {}

  async barberoExiste(barberiaId: string, barberoId: string): Promise<boolean> {
    return (await this.db.barbero.count({ where: { id: barberoId, barberiaId } })) > 0;
  }

  horario(barberoId: string): Promise<FranjaSemanal[]> {
    return this.db.horarioLaboral.findMany({
      where: { barberoId },
      orderBy: [{ diaSemana: "asc" }, { inicioMin: "asc" }],
      select: { diaSemana: true, inicioMin: true, finMin: true },
    });
  }

  async reemplazarHorario(barberoId: string, franjas: FranjaSemanal[]): Promise<void> {
    await this.db.$transaction([
      this.db.horarioLaboral.deleteMany({ where: { barberoId } }),
      this.db.horarioLaboral.createMany({ data: franjas.map((f) => ({ ...f, barberoId })) }),
    ]);
  }

  bloqueos(barberoId: string, desde: Date): Promise<BloqueoLeido[]> {
    return this.db.bloqueo.findMany({
      where: { barberoId, fin: { gt: desde } },
      orderBy: { inicio: "asc" },
      select: { id: true, inicio: true, fin: true, motivo: true },
    });
  }

  async crearBloqueo(barberoId: string, datos: Omit<BloqueoLeido, "id">): Promise<string> {
    return (await this.db.bloqueo.create({ data: { ...datos, barberoId }, select: { id: true } })).id;
  }

  async eliminarBloqueo(barberoId: string, bloqueoId: string): Promise<boolean> {
    return (await this.db.bloqueo.deleteMany({ where: { id: bloqueoId, barberoId } })).count > 0;
  }

  reservasActivasEntre(barberoId: string, inicio: Date, fin: Date): Promise<number> {
    return this.db.reserva.count({
      where: { barberoId, estado: { in: ["PENDIENTE", "CONFIRMADA"] }, inicio: { lt: fin }, fin: { gt: inicio } },
    });
  }
}
