import type { Prisma } from "../generado/client.js";
import type {
  ClienteRecordatorio, ClientesRecordatorioRedes, FiltroRecordatorioRedes, InvitacionesRedes,
} from "../../../application/bot-whatsapp/puertos/invitaciones-redes.js";
import type { BaseDatos } from "../prisma.js";

export class InvitacionesRedesPrisma implements InvitacionesRedes, ClientesRecordatorioRedes {
  constructor(private readonly db: BaseDatos) {}

  async reclamar(barberiaId: string, telefono: string, ahora: Date, desde: Date): Promise<boolean> {
    // Un solo UPDATE condicionado: la base decide quién gana si llegan dos envíos juntos.
    const { count } = await this.db.cliente.updateMany({
      where: { barberiaId, telefono, redesBajaEn: null, OR: [{ redesInvitadoEn: null }, { redesInvitadoEn: { lt: desde } }] },
      data: { redesInvitadoEn: ahora },
    });
    return count === 1;
  }

  async liberar(barberiaId: string, telefono: string, ahora: Date): Promise<void> {
    await this.db.cliente.updateMany({ where: { barberiaId, telefono, redesInvitadoEn: ahora }, data: { redesInvitadoEn: null } });
  }

  async darDeBaja(barberiaId: string, telefono: string, ahora: Date): Promise<boolean> {
    const { count } = await this.db.cliente.updateMany({ where: { barberiaId, telefono }, data: { redesBajaEn: ahora } });
    return count > 0;
  }

  async candidatos(barberiaId: string, filtro: FiltroRecordatorioRedes): Promise<ClienteRecordatorio[]> {
    return this.db.cliente.findMany({ where: this.donde(barberiaId, filtro), select: { telefono: true, nombre: true }, orderBy: { creadoEn: "asc" } });
  }

  async contar(barberiaId: string, filtro: FiltroRecordatorioRedes) {
    const [destinatarios, bajas] = await Promise.all([
      this.db.cliente.count({ where: this.donde(barberiaId, filtro) }),
      this.db.cliente.count({ where: { barberiaId, redesBajaEn: { not: null } } }),
    ]);
    return { destinatarios, bajas };
  }

  private donde(barberiaId: string, { sinCitaDesde, invitadoAntesDe }: FiltroRecordatorioRedes): Prisma.ClienteWhereInput {
    return {
      barberiaId,
      telefono: { startsWith: "+" },
      dePaso: false,
      redesBajaEn: null,
      OR: [{ redesInvitadoEn: null }, { redesInvitadoEn: { lt: invitadoAntesDe } }],
      // Ya vino alguna vez (no es un número que solo escribió) y no tiene citas desde el mes pasado.
      reservas: { some: { estado: { in: ["COMPLETADA", "CONFIRMADA", "NO_ASISTIO"] } }, none: { inicio: { gte: sinCitaDesde }, estado: { not: "CANCELADA" } } },
    };
  }
}
