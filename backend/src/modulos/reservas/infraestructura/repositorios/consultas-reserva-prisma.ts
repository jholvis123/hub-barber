import type { BaseDatos } from "../../../../compartido/infraestructura/base-datos/prisma.js";
import type { ConsultasReserva, ContactoReservaLeido, DetalleReservaLeido } from "../../aplicacion/puertos/consultas-reserva.js";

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
    };
  }

  async obtenerContacto(barberiaId: string, reservaId: string): Promise<ContactoReservaLeido | null> {
    const fila = await this.db.reserva.findFirst({
      where: { id: reservaId, barberiaId },
      select: { cliente: { select: { telefono: true, nombre: true } } },
    });
    return fila?.cliente ?? null;
  }
}
