import type { AcuerdoGuardado, RepositorioAcuerdos } from "../../../application/pagos/puertos/repositorio-acuerdos.js";
import { MODALIDADES_PAGO, type ModalidadPago } from "../../../domain/barberias/reglas-barberia.js";
import type { AcuerdoPago } from "../../../domain/pagos/acuerdo-pago.js";
import type { BaseDatos } from "../prisma.js";

interface Fila {
  id: string;
  barberoId: string;
  modalidad: string;
  sueldoCentavos: number;
  porcentaje: number;
  porcentajes: unknown;
  desde: Date;
}

export class RepositorioAcuerdosPrisma implements RepositorioAcuerdos {
  constructor(private readonly db: BaseDatos) {}

  async vigente(barberiaId: string, barberoId: string, en: Date): Promise<AcuerdoGuardado | null> {
    const fila = await this.db.acuerdoPago.findFirst({ where: { barberiaId, barberoId, desde: { lte: en } }, orderBy: { desde: "desc" } });
    return fila ? aAcuerdo(fila) : null;
  }

  async programado(barberiaId: string, barberoId: string, en: Date): Promise<AcuerdoGuardado | null> {
    const fila = await this.db.acuerdoPago.findFirst({ where: { barberiaId, barberoId, desde: { gt: en } }, orderBy: { desde: "asc" } });
    return fila ? aAcuerdo(fila) : null;
  }

  async agregar(d: { barberiaId: string; barberoId: string; acuerdo: AcuerdoPago; desde: Date; creadoPorId: string | null }): Promise<AcuerdoGuardado> {
    const fila = await this.db.acuerdoPago.create({
      data: {
        barberiaId: d.barberiaId,
        barberoId: d.barberoId,
        modalidad: d.acuerdo.modalidad,
        sueldoCentavos: d.acuerdo.sueldoCentavos,
        porcentaje: d.acuerdo.porcentaje,
        porcentajes: d.acuerdo.porcentajes,
        desde: d.desde,
        creadoPorId: d.creadoPorId,
      },
    });
    return aAcuerdo(fila);
  }

  async quitarProgramados(barberiaId: string, barberoId: string, en: Date): Promise<void> {
    await this.db.acuerdoPago.deleteMany({ where: { barberiaId, barberoId, desde: { gt: en } } });
  }

  async contexto(barberiaId: string, barberoId: string): Promise<{ zonaHoraria: string; serviciosIds: string[] } | null> {
    const barbero = await this.db.barbero.findFirst({
      where: { id: barberoId, barberiaId },
      select: { barberia: { select: { zonaHoraria: true, servicios: { select: { id: true } } } } },
    });
    if (!barbero) return null;
    return { zonaHoraria: barbero.barberia.zonaHoraria, serviciosIds: barbero.barberia.servicios.map((s) => s.id) };
  }
}

function aAcuerdo(f: Fila): AcuerdoGuardado {
  const porcentajes: Record<string, number> = {};
  if (f.porcentajes && typeof f.porcentajes === "object" && !Array.isArray(f.porcentajes)) {
    for (const [id, pct] of Object.entries(f.porcentajes)) if (typeof pct === "number") porcentajes[id] = pct;
  }
  const modalidad: ModalidadPago = (MODALIDADES_PAGO as readonly string[]).includes(f.modalidad) ? (f.modalidad as ModalidadPago) : "sueldo";
  return { id: f.id, barberoId: f.barberoId, modalidad, sueldoCentavos: f.sueldoCentavos, porcentaje: f.porcentaje, porcentajes, desde: f.desde };
}
