import type { BaseDatos } from "../prisma.js";
import type { BarberiaMensajeria, ContactoEquipo, DirectorioBarberias } from "../../../application/bot-whatsapp/puertos/directorio-barberias.js";

const CAMPOS = {
  id: true,
  slug: true,
  nombre: true,
  direccion: true,
  zonaHoraria: true,
  whatsappPhoneNumberId: true,
  temaId: true,
  marca: true,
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
}

export class DirectorioBarberiasPrisma implements DirectorioBarberias {
  constructor(private readonly db: BaseDatos) {}

  async porPhoneNumberId(phoneNumberId: string): Promise<BarberiaMensajeria | null> {
    const fila = await this.db.barberia.findFirst({ where: { whatsappPhoneNumberId: phoneNumberId, activa: true }, select: CAMPOS });
    return fila ? aBarberia(fila) : null;
  }

  async porId(barberiaId: string): Promise<BarberiaMensajeria | null> {
    const fila = await this.db.barberia.findFirst({ where: { id: barberiaId, activa: true }, select: CAMPOS });
    return fila ? aBarberia(fila) : null;
  }

  async contactosEquipo(barberiaId: string, barberoId: string): Promise<ContactoEquipo[]> {
    const [barbero, barberia] = await Promise.all([
      this.db.barbero.findFirst({ where: { id: barberoId, barberiaId }, select: { nombre: true, whatsapp: true } }),
      this.db.barberia.findUnique({ where: { id: barberiaId }, select: { whatsappDueno: true } }),
    ]);
    const contactos: ContactoEquipo[] = [];
    if (barbero?.whatsapp) contactos.push({ rol: "barbero", nombre: barbero.nombre, telefono: barbero.whatsapp });
    const dueno = barberia?.whatsappDueno;
    if (dueno && dueno !== barbero?.whatsapp) contactos.push({ rol: "dueno", nombre: null, telefono: dueno });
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
    slug: f.slug,
    nombre: f.nombre,
    direccion: f.direccion,
    zonaHoraria: f.zonaHoraria,
    phoneNumberId: f.whatsappPhoneNumberId,
    temaId: f.temaId,
    colorPrimario: typeof marca.colorPrimario === "string" ? marca.colorPrimario : null,
  };
}
