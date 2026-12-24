import { aEstiloBarberos } from "../../../domain/barberos/estilo-barberos.js";
import type { Prisma } from "../generado/client.js";
import type { BaseDatos } from "../prisma.js";
import { traducirUnicos } from "../errores-prisma.js";
import { aEstiloServicios } from "../../../domain/servicios/media-servicio.js";
import type { Marca } from "../../../domain/barberias/configuracion-barberia.js";
import type { ResultadoEliminacion } from "../../../application/compartido/dto/resultado-eliminacion.js";
import type { BarberiaAdminLeida, FilaBarberia, RepositorioBarberiasAdmin } from "../../../application/barberias/puertos/repositorio-barberias-admin.js";
import { aUbicacion } from "../../../domain/barberias/ubicacion.js";
import { asegurarNumeroWhatsapp } from "../bot-whatsapp/unicidad-numero-whatsapp.js";

const MENSAJES_UNICOS = {
  slug: "Ese enlace ya lo usa otra barbería",
  whatsapp_phone_number_id: "Ese número de WhatsApp ya está conectado a otra barbería",
};

export class RepositorioBarberiasAdminPrisma implements RepositorioBarberiasAdmin {
  constructor(private readonly db: BaseDatos) {}

  async listar(desde: Date): Promise<BarberiaAdminLeida[]> {
    const filas = await this.db.barberia.findMany({ where: { eliminadaEn: null }, orderBy: { nombre: "asc" }, include: incluirTotales(desde) });
    return filas.map(aLeida);
  }

  async obtener(id: string, desde: Date): Promise<BarberiaAdminLeida | null> {
    const fila = await this.db.barberia.findUnique({ where: { id }, include: incluirTotales(desde) });
    return fila && !fila.eliminadaEn ? aLeida(fila) : null;
  }

  async slugEnUso(slug: string, exceptoId?: string): Promise<boolean> {
    return (await this.db.barberia.count({ where: { slug, ...(exceptoId ? { id: { not: exceptoId } } : {}) } })) > 0;
  }

  async numeroWhatsappEnUso(phoneNumberId: string, exceptoId?: string): Promise<boolean> {
    return (await this.db.barberia.count({ where: { whatsappPhoneNumberId: phoneNumberId, ...(exceptoId ? { id: { not: exceptoId } } : {}) } })) > 0;
  }

  async crear(datos: FilaBarberia): Promise<string> {
    const crear = async (tx: Prisma.TransactionClient) => (await tx.barberia.create({ data: { ...datos, marca: { ...datos.marca } }, select: { id: true } })).id;
    const phoneNumberId = datos.whatsappPhoneNumberId;
    return traducirUnicos(MENSAJES_UNICOS, () => phoneNumberId
      ? this.db.$transaction(async (tx) => {
        await asegurarNumeroWhatsapp(tx, phoneNumberId);
        return crear(tx);
      })
      : crear(this.db));
  }

  async actualizar(id: string, cambios: Partial<FilaBarberia>): Promise<void> {
    const { marca, ...resto } = cambios;
    const actualizar = (tx: Prisma.TransactionClient) =>
      tx.barberia.update({ where: { id }, data: { ...resto, ...(marca ? { marca: { ...marca } } : {}) } });
    const phoneNumberId = resto.whatsappPhoneNumberId;
    await traducirUnicos(MENSAJES_UNICOS, () => phoneNumberId
      ? this.db.$transaction(async (tx) => {
        await asegurarNumeroWhatsapp(tx, phoneNumberId, id);
        return actualizar(tx);
      })
      : actualizar(this.db));
  }

  async eliminar(id: string): Promise<{ resultado: ResultadoEliminacion; claves: string[] } | null> {
    return this.db.$transaction(async (tx) => {
      const [fila] = await tx.$queryRaw<{ slug: string }[]>`
        SELECT slug FROM barberias WHERE id = ${id}::uuid AND eliminada_en IS NULL FOR UPDATE`;
      if (!fila) return null;
      const claves = await clavesDeArchivos(tx, id);
      const historial = await tx.barberia.findFirst({ where: { id, OR: [
        { reservas: { some: {} } }, { cobros: { some: {} } }, { cajas: { some: {} } }, { liquidaciones: { some: {} } },
        { devoluciones: { some: {} } }, { pagosAdelanto: { some: {} } }, { cierresPeriodo: { some: {} } },
      ] }, select: { id: true } });
      if (!historial) {
        await tx.barberia.delete({ where: { id } });
        return { resultado: "eliminado" as const, claves };
      }
      // Con historial: se conserva para la contabilidad, pero nadie la ve ni la usa.
      await tx.administrador.updateMany({ where: { barberiaId: id }, data: { activo: false, versionAcceso: { increment: 1 } } });
      await tx.administrador.updateMany({ where: { barbero: { barberiaId: id } }, data: { activo: false, versionAcceso: { increment: 1 } } });
      await tx.conexionWhatsapp.deleteMany({ where: { barberiaId: id } });
      await tx.barberia.update({ where: { id }, data: {
        activa: false, eliminadaEn: new Date(), slug: `${fila.slug}-eliminada-${id.slice(0, 8)}`,
        whatsappPhoneNumberId: null, whatsappNumero: null, whatsappDueno: null, fotoEntrada: null,
      } });
      return { resultado: "archivado" as const, claves: claves.filter((c) => c.includes("/entrada")) };
    });
  }

  async fotoEntrada(id: string): Promise<string | null | undefined> {
    const fila = await this.db.barberia.findUnique({ where: { id }, select: { fotoEntrada: true } });
    return fila ? fila.fotoEntrada : undefined;
  }

  async guardarFotoEntrada(id: string, clave: string | null): Promise<void> {
    await this.db.barberia.update({ where: { id }, data: { fotoEntrada: clave } });
  }
}

function incluirTotales(desde: Date) {
  return {
    _count: {
      select: {
        barberos: { where: { activo: true } },
        servicios: { where: { activo: true } },
        reservas: { where: { inicio: { gte: desde }, estado: { in: ["PENDIENTE", "CONFIRMADA"] } } },
      },
    },
  } satisfies Prisma.BarberiaInclude;
}

type FilaConTotales = Prisma.BarberiaGetPayload<{ include: ReturnType<typeof incluirTotales> }>;

function aLeida(f: FilaConTotales): BarberiaAdminLeida {
  return {
    id: f.id,
    slug: f.slug,
    nombre: f.nombre,
    direccion: f.direccion,
    referencias: f.referencias,
    ubicacion: aUbicacion(f.latitud, f.longitud),
    fotoEntrada: f.fotoEntrada,
    zonaHoraria: f.zonaHoraria,
    moneda: f.moneda,
    temaId: f.temaId,
    marca: esObjeto(f.marca) ? (f.marca as Marca) : {},
    pasosReserva: f.pasosReserva,
    estiloServicios: aEstiloServicios(f.estiloServicios),
    estiloBarberos: aEstiloBarberos(f.estiloBarberos),
    whatsappPhoneNumberId: f.whatsappPhoneNumberId,
    whatsappNumero: f.whatsappNumero,
    whatsappDueno: f.whatsappDueno,
    activa: f.activa,
    creadoEn: f.creadoEn,
    totales: {
      barberosActivos: f._count.barberos,
      serviciosActivos: f._count.servicios,
      reservasProximas: f._count.reservas,
    },
  };
}

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Fotos y videos de la barbería guardados en el almacén. */
async function clavesDeArchivos(tx: Prisma.TransactionClient, id: string): Promise<string[]> {
  const [barberia, servicios, barberos, trabajos] = await Promise.all([
    tx.barberia.findUnique({ where: { id }, select: { fotoEntrada: true } }),
    tx.servicio.findMany({ where: { barberiaId: id }, select: { mediaClave: true, mediaPortada: true } }),
    tx.barbero.findMany({ where: { barberiaId: id }, select: { fotoRetrato: true, fotoCuerpo: true } }),
    tx.trabajoBarbero.findMany({ where: { barbero: { barberiaId: id } }, select: { imagen: true } }),
  ]);
  return [barberia?.fotoEntrada, ...servicios.flatMap((s) => [s.mediaClave, s.mediaPortada]),
    ...barberos.flatMap((b) => [b.fotoRetrato, b.fotoCuerpo]), ...trabajos.map((t) => t.imagen)]
    .filter((c): c is string => !!c);
}
