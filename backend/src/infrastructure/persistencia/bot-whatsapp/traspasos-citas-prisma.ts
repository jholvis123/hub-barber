import type { RepositorioTraspasos, TraspasoCitas } from "../../../application/bot-whatsapp/puertos/traspasos-citas.js";
import { ESTADOS_TRASPASO, MINUTOS_RESPUESTA_TRASPASO, MOTIVOS_REUBICACION, type EstadoTraspaso, type MotivoReubicacion } from "../../../domain/reservas/reubicacion.js";
import type { BaseDatos } from "../prisma.js";

type Fila = { id: string; barberiaId: string; barberoOrigenId: string; barberoDestinoId: string; fecha: string; motivo: string; estado: string };

function aTraspaso(f: Fila): TraspasoCitas {
  return {
    id: f.id, barberiaId: f.barberiaId, barberoOrigenId: f.barberoOrigenId, barberoDestinoId: f.barberoDestinoId, fecha: f.fecha,
    motivo: (MOTIVOS_REUBICACION as readonly string[]).includes(f.motivo) ? f.motivo as MotivoReubicacion : "ninguno",
    estado: (ESTADOS_TRASPASO as readonly string[]).includes(f.estado) ? f.estado as EstadoTraspaso : "vencido",
  };
}

export class TraspasosCitasPrisma implements RepositorioTraspasos {
  constructor(private readonly db: BaseDatos) {}

  async crear(t: Omit<TraspasoCitas, "id" | "estado">): Promise<TraspasoCitas | null> {
    try {
      return aTraspaso(await this.db.traspasoCitas.create({ data: { ...t, estado: "pendiente" } }));
    } catch (error) {
      // Índice único parcial: ya hay un pedido pendiente de ese barbero para ese día.
      if (error instanceof Error && "code" in error && error.code === "P2002") return null;
      throw error;
    }
  }

  async obtener(barberiaId: string, id: string): Promise<TraspasoCitas | null> {
    const f = await this.db.traspasoCitas.findFirst({ where: { id, barberiaId } });
    return f ? aTraspaso(f) : null;
  }

  async delDia(barberiaId: string, barberoOrigenId: string, fecha: string): Promise<TraspasoCitas[]> {
    return (await this.db.traspasoCitas.findMany({ where: { barberiaId, barberoOrigenId, fecha }, orderBy: { creadoEn: "asc" } })).map(aTraspaso);
  }

  async pendientePara(barberiaId: string, barberoDestinoId: string, desde: Date): Promise<TraspasoCitas | null> {
    const f = await this.db.traspasoCitas.findFirst({ where: { barberiaId, barberoDestinoId, estado: "pendiente", creadoEn: { gte: desde } },
      orderBy: { creadoEn: "desc" } });
    return f ? aTraspaso(f) : null;
  }

  async cerrar(barberiaId: string, id: string, a: Exclude<EstadoTraspaso, "pendiente">, ahora: Date): Promise<boolean> {
    const r = await this.db.traspasoCitas.updateMany({ where: { id, barberiaId, estado: "pendiente",
      ...(a !== "vencido" && { creadoEn: { gte: new Date(+ahora - MINUTOS_RESPUESTA_TRASPASO * 60_000) } }) },
      data: { estado: a, respondidoEn: ahora } });
    return r.count === 1;
  }
}
