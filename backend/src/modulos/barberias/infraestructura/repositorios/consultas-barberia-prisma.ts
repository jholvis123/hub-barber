import type { BaseDatos } from "../../../../compartido/infraestructura/base-datos/prisma.js";
import type { BarberiaPublicaLeida, ConsultasBarberia } from "../../aplicacion/puertos/consultas-barberia.js";

export class ConsultasBarberiaPrisma implements ConsultasBarberia {
  constructor(private readonly db: BaseDatos) {}

  async buscarPublicaPorSlug(slug: string): Promise<BarberiaPublicaLeida | null> {
    const fila = await this.db.barberia.findFirst({
      where: { slug, activa: true },
      include: {
        barberos: {
          where: { activo: true },
          orderBy: [{ orden: "asc" }, { nombre: "asc" }],
          include: { servicios: { where: { servicio: { activo: true } }, select: { servicioId: true } } },
        },
        servicios: { where: { activo: true }, orderBy: [{ orden: "asc" }, { nombre: "asc" }] },
      },
    });
    if (!fila) return null;

    return {
      id: fila.id,
      slug: fila.slug,
      nombre: fila.nombre,
      direccion: fila.direccion,
      whatsappNumero: fila.whatsappNumero,
      zonaHoraria: fila.zonaHoraria,
      moneda: fila.moneda,
      temaId: fila.temaId,
      marca: esObjeto(fila.marca) ? fila.marca : {},
      pasosReserva: fila.pasosReserva,
      barberos: fila.barberos.map((b) => ({
        id: b.id,
        nombre: b.nombre,
        especialidad: b.especialidad,
        fotoRetrato: b.fotoRetrato,
        fotoCuerpo: b.fotoCuerpo,
        servicioIds: b.servicios.map((s) => s.servicioId),
      })),
      servicios: fila.servicios.map((s) => ({
        id: s.id,
        nombre: s.nombre,
        descripcion: s.descripcion,
        precioCentavos: s.precioCentavos,
        duracionMin: s.duracionMin,
      })),
    };
  }

  async buscarIdPorSlug(slug: string): Promise<string | null> {
    const fila = await this.db.barberia.findFirst({ where: { slug, activa: true }, select: { id: true } });
    return fila?.id ?? null;
  }
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}
