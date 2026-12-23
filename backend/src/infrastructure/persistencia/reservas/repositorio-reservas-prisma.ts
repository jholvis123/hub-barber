import { ErrorConflicto } from "../../../domain/compartido/error-dominio.js";
import type { BaseDatos } from "../prisma.js";
import type { Reserva } from "../../../domain/reservas/reserva.js";
import { ESTADOS_QUE_OCUPAN_AGENDA } from "../../../domain/reservas/estado-reserva.js";
import type { RepositorioReservas } from "../../../domain/reservas/repositorio-reservas.js";
import { filaAReserva, reservaAFila } from "./reserva.mapeador.js";

/** Nombre de la restricción creada en la migración "evitar_reservas_solapadas". */
const RESTRICCION_SIN_SOLAPE = "reservas_sin_solape";
const MENSAJE_OCUPADO = "Ese horario acaba de ser reservado por otra persona. Elige otro, por favor.";

export class RepositorioReservasPrisma implements RepositorioReservas {
  constructor(private readonly db: BaseDatos) {}

  /** Doble protección contra dobles reservas: 1. */
  async guardarNuevaSiLibre(reserva: Reserva): Promise<void> {
    const fila = reservaAFila(reserva);
    try {
      await this.db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${fila.barberoId}))`;

        const choques = await tx.reserva.count({
          where: {
            barberoId: fila.barberoId,
            estado: { in: [...ESTADOS_QUE_OCUPAN_AGENDA] },
            inicio: { lt: fila.fin },
            fin: { gt: fila.inicio },
          },
        });
        if (choques > 0) throw new ErrorConflicto(MENSAJE_OCUPADO);

        await tx.reserva.create({ data: fila });
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes(RESTRICCION_SIN_SOLAPE)) {
        throw new ErrorConflicto(MENSAJE_OCUPADO);
      }
      throw error;
    }
  }

  async buscarPorId(barberiaId: string, id: string): Promise<Reserva | null> {
    const fila = await this.db.reserva.findFirst({
      where: { id, barberiaId },
      include: { barberia: { select: { moneda: true } } },
    });
    if (!fila) return null;
    return filaAReserva({ ...fila, moneda: fila.barberia.moneda });
  }

  async actualizar(reserva: Reserva): Promise<void> {
    const { id, barberiaId, estado, notas, confirmadaEn, canceladaEn } = reservaAFila(reserva);
    try {
      await this.db.reserva.update({
        where: { id, barberiaId },
        data: { estado, notas, confirmadaEn, canceladaEn },
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes(RESTRICCION_SIN_SOLAPE)) {
        throw new ErrorConflicto(MENSAJE_OCUPADO);
      }
      throw error;
    }
  }

  async guardarReprogramacion(reserva: Reserva, inicioAnterior: Date): Promise<void> {
    const { id, barberiaId, inicio, fin, estado } = reservaAFila(reserva);
    try {
      const cambio = await this.db.reserva.updateMany({
        where: { id, barberiaId, inicio: inicioAnterior, estado }, data: { inicio, fin },
      });
      if (!cambio.count) throw new ErrorConflicto("La cita cambió. Vuelve a consultar tus citas.");
    } catch (error) {
      if (error instanceof Error && error.message.includes(RESTRICCION_SIN_SOLAPE)) throw new ErrorConflicto(MENSAJE_OCUPADO);
      throw error;
    }
  }

  /** Guarda el cambio de barbero (y de hora) solo si la cita sigue como se leyó: mismo barbero, misma hora, mismo estado. */
  async guardarReasignacion(reserva: Reserva, anterior: { barberoId: string; inicio: Date }): Promise<void> {
    const { id, barberiaId, barberoId, inicio, fin, estado } = reservaAFila(reserva);
    try {
      const cambio = await this.db.reserva.updateMany({
        where: { id, barberiaId, barberoId: anterior.barberoId, inicio: anterior.inicio, estado }, data: { barberoId, inicio, fin },
      });
      if (!cambio.count) throw new ErrorConflicto("La cita cambió. Vuelve a consultar tus citas.");
    } catch (error) {
      if (error instanceof Error && error.message.includes(RESTRICCION_SIN_SOLAPE)) throw new ErrorConflicto(MENSAJE_OCUPADO);
      throw error;
    }
  }
}
