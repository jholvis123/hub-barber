import type { PropuestaReubicacion, RepositorioPropuestasReubicacion } from "../../../application/bot-whatsapp/puertos/propuestas-reubicacion.js";
import { ESTADOS_PROPUESTA, MOTIVOS_REUBICACION, type EstadoPropuesta, type MotivoReubicacion } from "../../../domain/reservas/reubicacion.js";
import type { BaseDatos } from "../prisma.js";

type Fila = { id: string; barberiaId: string; reservaId: string; barberoOriginalId: string; inicio: Date; barberoPropuestoId: string | null;
  motivo: string; estado: string; telefono: string };

function aPropuesta(f: Fila): PropuestaReubicacion {
  return {
    id: f.id, barberiaId: f.barberiaId, reservaId: f.reservaId, barberoOriginalId: f.barberoOriginalId, inicio: f.inicio,
    barberoPropuestoId: f.barberoPropuestoId, telefono: f.telefono,
    motivo: (MOTIVOS_REUBICACION as readonly string[]).includes(f.motivo) ? f.motivo as MotivoReubicacion : "ninguno",
    estado: (ESTADOS_PROPUESTA as readonly string[]).includes(f.estado) ? f.estado as EstadoPropuesta : "sin_respuesta",
  };
}

export class PropuestasReubicacionPrisma implements RepositorioPropuestasReubicacion {
  constructor(private readonly db: BaseDatos) {}

  async crear(p: Omit<PropuestaReubicacion, "id">): Promise<PropuestaReubicacion | null> {
    try {
      return aPropuesta(await this.db.propuestaReubicacion.create({ data: p }));
    } catch (error) {
      // Índice único parcial: la cita ya tiene una propuesta abierta.
      if (error instanceof Error && "code" in error && error.code === "P2002") return null;
      throw error;
    }
  }

  async obtener(barberiaId: string, id: string): Promise<PropuestaReubicacion | null> {
    const f = await this.db.propuestaReubicacion.findFirst({ where: { id, barberiaId } });
    return f ? aPropuesta(f) : null;
  }

  async avanzar(barberiaId: string, id: string, de: EstadoPropuesta, a: EstadoPropuesta, ahora: Date): Promise<boolean> {
    const r = await this.db.propuestaReubicacion.updateMany({ where: { id, barberiaId, estado: de }, data: { estado: a, respondidaEn: ahora } });
    return r.count === 1;
  }
}
