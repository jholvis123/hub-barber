import { ErrorConflicto } from "../../../../compartido/dominio/errores/error-dominio.js";
import type { BaseDatos } from "../../../../compartido/infraestructura/base-datos/prisma.js";
import type { Reserva } from "../../dominio/entidades/reserva.js";
import { ESTADOS_QUE_OCUPAN_AGENDA } from "../../dominio/objetos-valor/estado-reserva.js";
import type { RepositorioReservas } from "../../dominio/repositorios/repositorio-reservas.js";
import { filaAReserva, reservaAFila } from "../mapeadores/reserva.mapeador.js";

/** Nombre de la restricción creada en la migración "evitar_reservas_solapadas". */
const RESTRICCION_SIN_SOLAPE = "reservas_sin_solape";
const MENSAJE_OCUPADO = "Ese horario acaba de ser reservado por otra persona. Elige otro, por favor.";

export class RepositorioReservasPrisma implements RepositorioReservas {
  constructor(private readonly db: BaseDatos) {}

  /**
   * Doble protección contra dobles reservas:
   *  1. Bloqueo por barbero dentro de la transacción: los pedidos del mismo barbero se atienden de a uno.
   *  2. Restricción EXCLUDE en PostgreSQL: aunque algo se saltara el paso 1, la base rechaza el solape.
   */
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
    const { id, barberiaId, inicio, fin, estado, notas, confirmadaEn, canceladaEn } = reservaAFila(reserva);
    try {
      await this.db.reserva.update({
        where: { id, barberiaId },
        data: { inicio, fin, estado, notas, confirmadaEn, canceladaEn },
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes(RESTRICCION_SIN_SOLAPE)) {
        throw new ErrorConflicto(MENSAJE_OCUPADO);
      }
      throw error;
    }
  }
}
