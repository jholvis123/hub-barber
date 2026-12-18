import type { CobroDevolvible, NuevaDevolucion, RepositorioDevoluciones } from "../../../application/caja/puertos/repositorio-devoluciones.js";
import type { BaseDatos } from "../prisma.js";

export class RepositorioDevolucionesPrisma implements RepositorioDevoluciones {
  constructor(private readonly db: BaseDatos) {}

  async cobroDeReserva(barberiaId: string, reservaId: string): Promise<CobroDevolvible | null> {
    const c = await this.db.cobro.findFirst({
      where: { barberiaId, reservaId },
      select: {
        id: true,
        barberoId: true,
        metodo: true,
        cobradoCentavos: true,
        comisionCentavos: true,
        devoluciones: { select: { montoCentavos: true, comisionPerdidaCentavos: true } },
        reserva: { select: { cliente: { select: { nombre: true } }, servicio: { select: { nombre: true } } } },
      },
    });
    if (!c) return null;
    return {
      id: c.id,
      barberoId: c.barberoId,
      metodo: c.metodo === "QR" ? "QR" : "EFECTIVO",
      cobradoCentavos: c.cobradoCentavos,
      comisionCentavos: c.comisionCentavos,
      devueltoCentavos: c.devoluciones.reduce((a, d) => a + d.montoCentavos, 0),
      perdidaCentavos: c.devoluciones.reduce((a, d) => a + d.comisionPerdidaCentavos, 0),
      cliente: c.reserva.cliente.nombre,
      servicio: c.reserva.servicio.nombre,
    };
  }

  async registrar(d: NuevaDevolucion): Promise<void> {
    await this.db.$transaction(async (tx) => {
      const salida = d.salida
        ? await tx.salidaCaja.create({
            data: {
              cajaId: d.salida.cajaId,
              motivo: "devolucion",
              montoCentavos: d.montoCentavos,
              nota: d.salida.nota || null,
              registradoPorId: d.registradoPorId,
              creadoEn: d.en,
            },
            select: { id: true },
          })
        : null;
      await tx.devolucion.create({
        data: {
          barberiaId: d.barberiaId,
          cobroId: d.cobroId,
          barberoId: d.barberoId,
          montoCentavos: d.montoCentavos,
          culpaBarbero: d.culpaBarbero,
          comisionPerdidaCentavos: d.comisionPerdidaCentavos,
          metodo: d.metodo,
          salidaId: salida?.id ?? null,
          nota: d.nota,
          registradoPorId: d.registradoPorId,
          creadoEn: d.en,
        },
      });
    });
  }
}
