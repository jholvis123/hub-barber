import type { CitaPorCobrar, NuevoCobro, RepositorioCobros } from "../../../application/caja/puertos/repositorio-cobros.js";
import { ErrorConflicto } from "../../../domain/compartido/error-dominio.js";
import { traducirUnicos } from "../errores-prisma.js";
import type { BaseDatos } from "../prisma.js";

export class RepositorioCobrosPrisma implements RepositorioCobros {
  constructor(private readonly db: BaseDatos) {}

  async yaCobrada(barberiaId: string, reservaId: string): Promise<boolean> {
    return (await this.db.cobro.count({ where: { barberiaId, reservaId } })) > 0;
  }

  async barberoActivo(barberiaId: string, barberoId: string): Promise<string | null> {
    const fila = await this.db.barbero.findFirst({ where: { id: barberoId, barberiaId, activo: true }, select: { nombre: true } });
    return fila?.nombre ?? null;
  }

  async comisionServicio(barberiaId: string, servicioId: string): Promise<number | null> {
    const fila = await this.db.servicio.findFirst({ where: { id: servicioId, barberiaId }, select: { comisionPorcentaje: true } });
    return fila?.comisionPorcentaje ?? null;
  }

  async registrar(cobro: NuevoCobro, completar: boolean): Promise<void> {
    await traducirUnicos({ reserva_id: "Esta cita ya se cobró" }, () =>
      this.db.$transaction(async (tx) => {
        if (completar) {
          // Solo si sigue vigente: si otro la cambió mientras tanto, no se cobra.
          const { count } = await tx.reserva.updateMany({
            where: { id: cobro.reservaId, barberiaId: cobro.barberiaId, estado: { in: ["PENDIENTE", "CONFIRMADA"] } },
            data: { estado: "COMPLETADA" },
          });
          if (count === 0) throw new ErrorConflicto("La cita cambió mientras la cerrabas; vuelve a intentarlo");
        }
        await tx.cobro.create({ data: cobro });
      }),
    );
  }

  async porCobrar(barberiaId: string, desde: Date): Promise<CitaPorCobrar[]> {
    const filas = await this.db.reserva.findMany({
      where: { barberiaId, estado: "COMPLETADA", inicio: { gte: desde }, cobro: null },
      orderBy: { inicio: "asc" },
      take: 200,
      include: {
        barbero: { select: { id: true, nombre: true } },
        servicio: { select: { id: true, nombre: true } },
        cliente: { select: { nombre: true, telefono: true } },
        adelanto: { select: { estado: true, montoCentavos: true } },
      },
    });
    return filas.map((r) => ({
      reservaId: r.id, inicio: r.inicio, precioCentavos: r.precioCentavos, barbero: r.barbero, servicio: r.servicio, cliente: r.cliente,
      adelantoCentavos: r.adelanto?.estado === "aprobado" ? r.adelanto.montoCentavos : 0,
    }));
  }
}
