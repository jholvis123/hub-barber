import type { BaseDatos } from "../../../../compartido/infraestructura/base-datos/prisma.js";
import type { CatalogoReservas, ServicioReservable } from "../../aplicacion/puertos/catalogo-reservas.js";

export class CatalogoReservasPrisma implements CatalogoReservas {
  constructor(private readonly db: BaseDatos) {}

  async obtenerServicio(barberiaId: string, servicioId: string): Promise<ServicioReservable | null> {
    const fila = await this.db.servicio.findFirst({
      where: { id: servicioId, barberiaId, activo: true, barberia: { activa: true } },
      select: {
        precioCentavos: true,
        duracionMin: true,
        barberia: { select: { moneda: true, zonaHoraria: true } },
      },
    });
    if (!fila) return null;
    return {
      precioCentavos: fila.precioCentavos,
      duracionMin: fila.duracionMin,
      moneda: fila.barberia.moneda,
      zonaHoraria: fila.barberia.zonaHoraria,
    };
  }
}
