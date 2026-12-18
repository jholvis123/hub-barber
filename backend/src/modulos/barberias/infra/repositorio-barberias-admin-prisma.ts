import { aEstiloBarberos } from "../../barberos/reglas/estilo-barberos.js";
import type { Prisma } from "../../../compartido/infra/base-datos/generado/client.js";
import type { BaseDatos } from "../../../compartido/infra/base-datos/prisma.js";
import { traducirUnicos } from "../../../compartido/infra/base-datos/errores-prisma.js";
import { aEstiloServicios } from "../../servicios/reglas/media-servicio.js";
import type { Marca } from "../reglas/configuracion-barberia.js";
import { aUbicacion } from "../reglas/ubicacion.js";
import type { BarberiaAdminLeida, FilaBarberia, RepositorioBarberiasAdmin } from "../contratos/repositorio-barberias-admin.js";

const MENSAJES_UNICOS = {
  slug: "Ese enlace ya lo usa otra barbería",
  whatsapp_phone_number_id: "Ese número de WhatsApp ya está conectado a otra barbería",
};

export class RepositorioBarberiasAdminPrisma implements RepositorioBarberiasAdmin {
  constructor(private readonly db: BaseDatos) {}

  async listar(desde: Date): Promise<BarberiaAdminLeida[]> {
    const filas = await this.db.barberia.findMany({ orderBy: { nombre: "asc" }, include: incluirTotales(desde) });
    return filas.map(aLeida);
  }

  async obtener(id: string, desde: Date): Promise<BarberiaAdminLeida | null> {
    const fila = await this.db.barberia.findUnique({ where: { id }, include: incluirTotales(desde) });
    return fila ? aLeida(fila) : null;
  }

  async slugEnUso(slug: string, exceptoId?: string): Promise<boolean> {
    return (await this.db.barberia.count({ where: { slug, ...(exceptoId ? { id: { not: exceptoId } } : {}) } })) > 0;
  }

  async numeroWhatsappEnUso(phoneNumberId: string, exceptoId?: string): Promise<boolean> {
    return (await this.db.barberia.count({ where: { whatsappPhoneNumberId: phoneNumberId, ...(exceptoId ? { id: { not: exceptoId } } : {}) } })) > 0;
  }

  async crear(datos: FilaBarberia): Promise<string> {
    return traducirUnicos(MENSAJES_UNICOS, async () => (await this.db.barberia.create({ data: { ...datos, marca: { ...datos.marca } }, select: { id: true } })).id);
  }

  async actualizar(id: string, cambios: Partial<FilaBarberia>): Promise<void> {
    const { marca, ...resto } = cambios;
    await traducirUnicos(MENSAJES_UNICOS, () =>
      this.db.barberia.update({ where: { id }, data: { ...resto, ...(marca ? { marca: { ...marca } } : {}) } }),
    );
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
