import type { BaseDatos } from "../prisma.js";
import type { LlegadaLeida, RepositorioLlegadas } from "../../../application/reservas/puertos/repositorio-llegadas.js";
import { aEstadoLlegada, type EstadoLlegada } from "../../../domain/reservas/llegada.js";

export class RepositorioLlegadasPrisma implements RepositorioLlegadas {
  constructor(private readonly db: BaseDatos) {}

  async leer(barberiaId: string, reservaId: string): Promise<LlegadaLeida | null> {
    const fila = await this.db.reserva.findFirst({ where: { id: reservaId, barberiaId }, select: { estado: true, llegada: true } });
    return fila ? { estado: fila.estado, llegada: aEstadoLlegada(fila.llegada) } : null;
  }

  async guardar(reservaId: string, llegada: EstadoLlegada, en: Date): Promise<void> {
    await this.db.reserva.update({ where: { id: reservaId }, data: { llegada, llegadaEn: en } });
  }
}
