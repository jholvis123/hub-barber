import type { CitaDelDia, CobroDelDia } from "../../../domain/caja/dia-caja.js";

/** Lo que pasó en la barbería en un día, para la caja. */
export interface ConsultasDiaCaja {
  /** Cobros hechos entre desde y hasta, citas que empiezan en ese rango y adelantos aprobados en él. */
  dia(barberiaId: string, desde: Date, hasta: Date): Promise<{ cobros: CobroDelDia[]; citas: CitaDelDia[]; adelantosRecibidosCentavos: number }>;
}
