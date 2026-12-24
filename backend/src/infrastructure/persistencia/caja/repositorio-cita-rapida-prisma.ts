import type { OpcionesCitaRapida, RepositorioCitaRapida } from "../../../application/caja/puertos/repositorio-cita-rapida.js";
import { traducirUnicos } from "../errores-prisma.js";
import type { BaseDatos } from "../prisma.js";

/** Teléfono del cliente de paso: no es un número, así nunca se le escribe. */
export const TELEFONO_CLIENTE_DE_PASO = "de-paso";

export class RepositorioCitaRapidaPrisma implements RepositorioCitaRapida {
  constructor(private readonly db: BaseDatos) {}

  async opciones(barberiaId: string): Promise<OpcionesCitaRapida | null> {
    const fila = await this.db.barberia.findFirst({
      where: { id: barberiaId, eliminadaEn: null },
      select: {
        moneda: true,
        servicios: { where: { activo: true, eliminadoEn: null }, orderBy: [{ orden: "asc" }, { nombre: "asc" }],
          select: { id: true, nombre: true, duracionMin: true, precioCentavos: true } },
        barberos: { where: { activo: true, eliminadoEn: null }, orderBy: [{ orden: "asc" }, { nombre: "asc" }], select: { id: true, nombre: true } },
      },
    });
    return fila;
  }

  async registrar(d: Parameters<RepositorioCitaRapida["registrar"]>[0]): Promise<void> {
    await traducirUnicos({ reservas_pkey: "Esa cita rápida ya se registró", PRIMARY: "Esa cita rápida ya se registró", id: "Esa cita rápida ya se registró" }, () =>
      this.db.$transaction(async (tx) => {
        const cliente = await tx.cliente.upsert({
          where: { barberiaId_telefono: { barberiaId: d.barberiaId, telefono: TELEFONO_CLIENTE_DE_PASO } },
          create: { barberiaId: d.barberiaId, telefono: TELEFONO_CLIENTE_DE_PASO, nombre: "Cliente de paso", dePaso: true },
          update: {},
          select: { id: true },
        });
        await tx.reserva.create({ data: {
          id: d.reservaId, barberiaId: d.barberiaId, barberoId: d.barberoId, clienteId: cliente.id, servicioId: d.servicioId,
          inicio: d.inicio, fin: d.fin, precioCentavos: d.cobro.precioCentavos, estado: "COMPLETADA", notas: "Cita rápida",
        } });
        await tx.cobro.create({ data: { ...d.cobro, reservaId: d.reservaId, barberiaId: d.barberiaId, barberoId: d.barberoId } });
      }),
    );
  }
}
