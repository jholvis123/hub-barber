import type { BaseDatos } from "../../../../compartido/infraestructura/base-datos/prisma.js";
import type {
  ContextoDisponibilidad,
  FranjaGuardada,
  FuenteDatosDisponibilidad,
  TramoOcupado,
} from "../../aplicacion/puertos/fuente-datos-disponibilidad.js";

const ESTADOS_ACTIVOS = ["PENDIENTE", "CONFIRMADA"] as const;

export class FuenteDatosDisponibilidadPrisma implements FuenteDatosDisponibilidad {
  constructor(private readonly db: BaseDatos) {}

  async obtenerContexto(barberiaId: string, barberoId: string, servicioId: string): Promise<ContextoDisponibilidad | null> {
    // Una sola consulta comprueba todo: barbería activa, barbero y servicio activos y de esa barbería,
    // y que el barbero ofrezca el servicio.
    const fila = await this.db.barberoServicio.findFirst({
      where: {
        barberoId,
        servicioId,
        barbero: { barberiaId, activo: true, barberia: { activa: true } },
        servicio: { barberiaId, activo: true },
      },
      select: {
        servicio: { select: { duracionMin: true } },
        barbero: { select: { barberia: { select: { zonaHoraria: true } } } },
      },
    });
    if (!fila) return null;
    return { zonaHoraria: fila.barbero.barberia.zonaHoraria, duracionMin: fila.servicio.duracionMin };
  }

  async obtenerFranjas(barberoId: string, diaSemana: number): Promise<FranjaGuardada[]> {
    return this.db.horarioLaboral.findMany({
      where: { barberoId, diaSemana },
      select: { inicioMin: true, finMin: true },
      orderBy: { inicioMin: "asc" },
    });
  }

  async obtenerOcupados(barberoId: string, desde: Date, hasta: Date): Promise<TramoOcupado[]> {
    const cruzaElRango = { inicio: { lt: hasta }, fin: { gt: desde } };
    const [reservas, bloqueos] = await Promise.all([
      this.db.reserva.findMany({
        where: { barberoId, estado: { in: [...ESTADOS_ACTIVOS] }, ...cruzaElRango },
        select: { inicio: true, fin: true },
      }),
      this.db.bloqueo.findMany({
        where: { barberoId, ...cruzaElRango },
        select: { inicio: true, fin: true },
      }),
    ]);
    return [...reservas, ...bloqueos];
  }
}
