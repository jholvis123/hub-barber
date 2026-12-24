import { leerFicha } from "../../../domain/guion-bot/ficha-bot.js";
import { aEstiloBarberos } from "../../../domain/barberos/estilo-barberos.js";
import { leerMedia } from "../servicios/repositorio-media-servicio-prisma.js";
import { aEstiloServicios } from "../../../domain/servicios/media-servicio.js";
import type { BaseDatos } from "../prisma.js";
import type { BarberiaPublicaLeida, ConsultasBarberia } from "../../../application/barberias/puertos/consultas-barberia.js";
import { aUbicacion } from "../../../domain/barberias/ubicacion.js";
import { conexionVigente } from "../../../application/bot-whatsapp/puertos/conexiones-whatsapp.js";

export class ConsultasBarberiaPrisma implements ConsultasBarberia {
  constructor(private readonly db: BaseDatos) {}

  async buscarPublicaPorSlug(slug: string): Promise<BarberiaPublicaLeida | null> {
    const fila = await this.db.barberia.findFirst({
      where: { slug, activa: true },
      include: {
        conexionWhatsapp: { select: { phoneNumberId: true, numero: true, verificadaEn: true, expiraEn: true, revocadaEn: true } },
        barberos: {
          where: { activo: true },
          orderBy: [{ orden: "asc" }, { nombre: "asc" }],
          include: {
            servicios: { where: { servicio: { activo: true } }, select: { servicioId: true } },
            trabajos: { orderBy: [{ orden: "asc" }, { creadoEn: "asc" }], select: { id: true, imagen: true, titulo: true } },
          },
        },
        servicios: { where: { activo: true }, orderBy: [{ orden: "asc" }, { nombre: "asc" }] },
      },
    });
    if (!fila) return null;

    const conexion = fila.conexionWhatsapp;
    const whatsappNumero = conexion?.phoneNumberId
      ? (conexionVigente(conexion, new Date()) ? conexion.numero : null)
      : fila.whatsappNumero;
    return {
      id: fila.id,
      slug: fila.slug,
      nombre: fila.nombre,
      direccion: fila.direccion,
      referencias: fila.referencias,
      ubicacion: aUbicacion(fila.latitud, fila.longitud),
      fotoEntrada: fila.fotoEntrada,
      whatsappNumero,
      zonaHoraria: fila.zonaHoraria,
      moneda: fila.moneda,
      temaId: fila.temaId,
      marca: esObjeto(fila.marca) ? fila.marca : {},
      pasosReserva: fila.pasosReserva,
      redes: leerFicha(fila.fichaBot).redes,
      estiloServicios: aEstiloServicios(fila.estiloServicios),
      estiloBarberos: aEstiloBarberos(fila.estiloBarberos),
      barberos: fila.barberos.map((b) => ({
        id: b.id,
        nombre: b.nombre,
        especialidad: b.especialidad,
        fotoRetrato: b.fotoRetrato,
        fotoCuerpo: b.fotoCuerpo,
        servicioIds: b.servicios.map((s) => s.servicioId),
        trabajos: b.trabajos,
      })),
      servicios: fila.servicios.map((s) => ({
        id: s.id,
        nombre: s.nombre,
        descripcion: s.descripcion,
        precioCentavos: s.precioCentavos,
        duracionMin: s.duracionMin,
        media: leerMedia(s),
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
