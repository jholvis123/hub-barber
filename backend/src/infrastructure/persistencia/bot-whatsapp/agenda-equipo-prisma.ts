import type { AgendaEquipo, BarberoActivo, BarberoEquipo, CitaEquipo } from "../../../application/bot-whatsapp/puertos/agenda-equipo.js";
import type { BaseDatos } from "../prisma.js";

export class AgendaEquipoPrisma implements AgendaEquipo {
  constructor(private readonly db: BaseDatos) {}

  async barberiasConWhatsapp(): Promise<string[]> {
    const filas = await this.db.barberia.findMany({
      where: { activa: true, OR: [{ whatsappPhoneNumberId: { not: null } }, { conexionWhatsapp: { isNot: null } }] },
      select: { id: true },
    });
    return filas.map((f) => f.id);
  }

  async barberosActivos(barberiaId: string): Promise<BarberoActivo[]> {
    const filas = await this.db.barbero.findMany({ where: { barberiaId, activo: true },
      select: { id: true, nombre: true, whatsapp: true, servicios: { select: { servicioId: true } } }, orderBy: { nombre: "asc" } });
    return filas.map((b) => ({ id: b.id, nombre: b.nombre, telefono: b.whatsapp, servicioIds: b.servicios.map((s) => s.servicioId) }));
  }

  async barberosConWhatsapp(barberiaId: string): Promise<BarberoEquipo[]> {
    const filas = await this.db.barbero.findMany({ where: { barberiaId, activo: true, whatsapp: { not: null } },
      select: { id: true, nombre: true, whatsapp: true }, orderBy: { nombre: "asc" } });
    return filas.map((b) => ({ id: b.id, nombre: b.nombre, telefono: b.whatsapp! }));
  }

  async barberoPorTelefono(barberiaId: string, telefono: string): Promise<BarberoEquipo | null> {
    const b = await this.db.barbero.findFirst({ where: { barberiaId, activo: true, whatsapp: telefono }, select: { id: true, nombre: true, whatsapp: true } });
    return b ? { id: b.id, nombre: b.nombre, telefono: b.whatsapp! } : null;
  }

  async citas(barberiaId: string, barberoId: string, desde: Date, hasta: Date): Promise<CitaEquipo[]> {
    const filas = await this.db.reserva.findMany({
      where: { barberiaId, barberoId, estado: { in: ["PENDIENTE", "CONFIRMADA"] }, inicio: { lt: hasta }, fin: { gt: desde } },
      orderBy: { inicio: "asc" }, take: 50,
      select: { id: true, inicio: true, fin: true, servicioId: true, servicio: { select: { nombre: true } }, cliente: { select: { nombre: true, telefono: true } } },
    });
    return filas.map((r) => ({ id: r.id, inicio: r.inicio, fin: r.fin, cliente: r.cliente.nombre, telefono: r.cliente.telefono,
      servicio: r.servicio.nombre, servicioId: r.servicioId }));
  }
}
