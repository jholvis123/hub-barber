import type { BaseDatos } from "../prisma.js";
import type { ClienteLeido, ConsultasClientesAdmin } from "../../../application/clientes/puertos/consultas-clientes-admin.js";

const SELECCION = {
  id: true,
  nombre: true,
  telefono: true,
  creadoEn: true,
  reservas: {
    orderBy: { inicio: "desc" },
    select: {
      id: true,
      inicio: true,
      estado: true,
      precioCentavos: true,
      barbero: { select: { nombre: true } },
      servicio: { select: { nombre: true } },
    },
  },
} as const;

type Fila = {
  id: string;
  nombre: string | null;
  telefono: string;
  creadoEn: Date;
  reservas: { id: string; inicio: Date; estado: string; precioCentavos: number; barbero: { nombre: string }; servicio: { nombre: string } }[];
};

export class ConsultasClientesAdminPrisma implements ConsultasClientesAdmin {
  constructor(private readonly db: BaseDatos) {}

  async listar(barberiaId: string, filtro: { buscar?: string; limite: number }): Promise<ClienteLeido[]> {
    const digitos = filtro.buscar?.replace(/\D/g, "") ?? "";
    const filas = await this.db.cliente.findMany({
      where: {
        barberiaId,
        // El cliente de paso de las citas rápidas no es una persona: no se lista.
        dePaso: false,
        ...(filtro.buscar
          ? {
              OR: [
                { nombre: { contains: filtro.buscar, mode: "insensitive" as const } },
                ...(digitos.length >= 3 ? [{ telefono: { contains: digitos } }] : []),
              ],
            }
          : {}),
      },
      // actualizadoEn cambia cada vez que el cliente vuelve a reservar.
      orderBy: { actualizadoEn: "desc" },
      take: filtro.limite,
      select: SELECCION,
    });
    return filas.map(aLeido);
  }

  async obtener(barberiaId: string, clienteId: string): Promise<ClienteLeido | null> {
    const fila = await this.db.cliente.findFirst({ where: { id: clienteId, barberiaId }, select: SELECCION });
    return fila ? aLeido(fila) : null;
  }

  async moneda(barberiaId: string): Promise<string | null> {
    return (await this.db.barberia.findUnique({ where: { id: barberiaId }, select: { moneda: true } }))?.moneda ?? null;
  }
}

function aLeido(f: Fila): ClienteLeido {
  return {
    id: f.id,
    nombre: f.nombre,
    telefono: f.telefono,
    creadoEn: f.creadoEn,
    citas: f.reservas.map((r) => ({
      id: r.id,
      inicio: r.inicio,
      estado: r.estado,
      precioCentavos: r.precioCentavos,
      barbero: r.barbero.nombre,
      servicio: r.servicio.nombre,
    })),
  };
}
