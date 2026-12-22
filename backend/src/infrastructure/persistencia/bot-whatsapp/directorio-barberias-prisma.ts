import type { BaseDatos } from "../prisma.js";
import type { BarberiaMensajeria, ContactoEquipo, DirectorioBarberias } from "../../../application/bot-whatsapp/puertos/directorio-barberias.js";
import { conexionVigente, type ConexionesWhatsapp } from "../../../application/bot-whatsapp/puertos/conexiones-whatsapp.js";

const CAMPOS = {
  id: true,
  slug: true,
  nombre: true,
  direccion: true,
  zonaHoraria: true,
  whatsappPhoneNumberId: true,
  temaId: true,
  marca: true,
  revisionCatalogo: true,
  fotoEntrada: true,
} as const;

interface Fila {
  id: string;
  slug: string;
  nombre: string;
  direccion: string | null;
  zonaHoraria: string;
  whatsappPhoneNumberId: string | null;
  temaId: string;
  marca: unknown;
  revisionCatalogo: bigint;
  fotoEntrada: string | null;
}

export class DirectorioBarberiasPrisma implements DirectorioBarberias {
  constructor(
    private readonly db: BaseDatos,
    private readonly conexiones: ConexionesWhatsapp,
    private readonly habilitarLegado: (barberiaId: string) => boolean,
  ) {}

  async porPhoneNumberId(phoneNumberId: string): Promise<BarberiaMensajeria | null> {
    const conexion = await this.conexiones.porNumero(phoneNumberId);
    if (conexion) return this.porId(conexion.barberiaId).then((b) => b?.phoneNumberId === phoneNumberId ? b : null);
    const fila = await this.db.barberia.findFirst({ where: { whatsappPhoneNumberId: phoneNumberId, activa: true }, select: { id: true } });
    const barberia = fila ? await this.porId(fila.id) : null;
    return barberia?.phoneNumberId === phoneNumberId ? barberia : null;
  }

  async porId(barberiaId: string): Promise<BarberiaMensajeria | null> {
    const fila = await this.db.barberia.findFirst({ where: { id: barberiaId, activa: true }, select: CAMPOS });
    if (!fila) return null;
    const barberia = aBarberia(fila);
    const conexion = await this.conexiones.porBarberia(barberiaId);
    if (conexion?.phoneNumberId) return {
      ...barberia,
      phoneNumberId: conexionVigente(conexion, new Date()) ? conexion.phoneNumberId : null,
      verificadaWhatsappEn: conexion.verificadaEn ?? undefined,
      ...((conexion.origen === "meta" || conexion.credencialGuardada) && conexion.wabaId && { messagingAccountId: conexion.wabaId }),
      coexistencia: conexion.coexistencia,
      ajustesWhatsapp: conexion.ajustes, plantillasPropias: true,
    };
    const numeroLegado = !conexion?.revocadaEn && barberia.phoneNumberId && this.habilitarLegado(barberiaId) &&
      !await this.conexiones.porNumero(barberia.phoneNumberId) ? barberia.phoneNumberId : null;
    return { ...barberia, phoneNumberId: numeroLegado, ...(conexion ? { ajustesWhatsapp: conexion.ajustes } : {}) };
  }

  async contactosEquipo(barberiaId: string, barberoId: string): Promise<ContactoEquipo[]> {
    const [barbero, barberia, conexion] = await Promise.all([
      this.db.barbero.findFirst({ where: { id: barberoId, barberiaId }, select: { nombre: true, whatsapp: true } }),
      this.db.barberia.findUnique({ where: { id: barberiaId }, select: { whatsappDueno: true } }),
      this.conexiones.porBarberia(barberiaId),
    ]);
    const contactos: ContactoEquipo[] = [];
    if (barbero?.whatsapp && conexion?.ajustes.funciones.avisarBarbero !== false) {
      contactos.push({ rol: "barbero", nombre: barbero.nombre, telefono: barbero.whatsapp });
    }
    const dueno = barberia?.whatsappDueno;
    if (dueno && conexion?.ajustes.funciones.avisarDueno !== false && !contactos.some((c) => c.telefono === dueno)) {
      contactos.push({ rol: "dueno", nombre: null, telefono: dueno });
    }
    return contactos;
  }

  async telefonoDueno(barberiaId: string): Promise<string | null> {
    const fila = await this.db.barberia.findUnique({ where: { id: barberiaId }, select: { whatsappDueno: true } });
    return fila?.whatsappDueno ?? null;
  }

  async esDelEquipo(barberiaId: string, telefono: string): Promise<boolean> {
    const [dueno, barberos] = await Promise.all([
      this.db.barberia.count({ where: { id: barberiaId, whatsappDueno: telefono } }),
      this.db.barbero.count({ where: { barberiaId, activo: true, whatsapp: telefono } }),
    ]);
    return dueno + barberos > 0;
  }
}

function aBarberia(f: Fila): BarberiaMensajeria {
  const marca = (f.marca ?? {}) as { colorPrimario?: unknown };
  return {
    id: f.id,
    revisionCatalogo: f.revisionCatalogo,
    slug: f.slug,
    nombre: f.nombre,
    direccion: f.direccion,
    zonaHoraria: f.zonaHoraria,
    phoneNumberId: f.whatsappPhoneNumberId,
    temaId: f.temaId,
    colorPrimario: typeof marca.colorPrimario === "string" ? marca.colorPrimario : null,
    fotoEntrada: f.fotoEntrada,
  };
}
