import type { BaseDatos } from "../prisma.js";
import type { ConsultasReserva, ContactoReservaLeido, DetalleReservaLeido } from "../../../application/reservas/puertos/consultas-reserva.js";
import { ESTADOS_QUE_OCUPAN_AGENDA } from "../../../domain/reservas/estado-reserva.js";

export class ConsultasReservaPrisma implements ConsultasReserva {
  constructor(private readonly db: BaseDatos) {}

  async obtenerDetalle(barberiaId: string, reservaId: string): Promise<DetalleReservaLeido | null> {
    const fila = await this.db.reserva.findFirst({
      where: { id: reservaId, barberiaId },
      include: {
        barberia: { select: { moneda: true, zonaHoraria: true } },
        barbero: { select: { id: true, nombre: true, fotoRetrato: true } },
        servicio: { select: { id: true, nombre: true, duracionMin: true } },
        cliente: { select: { nombre: true } },
        adelanto: { select: { montoCentavos: true, estado: true, venceEn: true } },
      },
    });
    if (!fila) return null;
    return {
      id: fila.id,
      estado: fila.estado,
      inicio: fila.inicio,
      fin: fila.fin,
      precioCentavos: fila.precioCentavos,
      notas: fila.notas,
      moneda: fila.barberia.moneda,
      zonaHoraria: fila.barberia.zonaHoraria,
      barbero: fila.barbero,
      servicio: fila.servicio,
      cliente: fila.cliente,
      adelanto: fila.adelanto,
    };
  }

  async obtenerContacto(barberiaId: string, reservaId: string): Promise<ContactoReservaLeido | null> {
    const fila = await this.db.reserva.findFirst({
      where: { id: reservaId, barberiaId },
      select: { cliente: { select: { telefono: true, nombre: true } } },
    });
    return fila?.cliente ?? null;
  }

  listarVigentesDelCliente(barberiaId: string, telefono: string, ahora: Date) {
    return this.db.reserva.findMany({
      where: { barberiaId, cliente: { barberiaId, telefono }, estado: { in: [...ESTADOS_QUE_OCUPAN_AGENDA] }, inicio: { gt: ahora } },
      orderBy: [{ inicio: "asc" }, { id: "asc" }],
      take: 100,
      select: { id: true, inicio: true, servicio: { select: { nombre: true } }, barbero: { select: { nombre: true } } },
    });
  }

  ultimasVisitasDelCliente(barberiaId: string, telefono: string) {
    return this.db.reserva.findMany({
      where: { barberiaId, cliente: { barberiaId, telefono }, estado: "COMPLETADA" },
      orderBy: [{ inicio: "desc" }, { id: "desc" }], take: 8,
      select: { inicio: true, servicio: { select: { nombre: true } }, barbero: { select: { nombre: true } } },
    });
  }
}
