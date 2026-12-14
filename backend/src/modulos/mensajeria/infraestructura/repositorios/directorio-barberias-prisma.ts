import type { BaseDatos } from "../../../../compartido/infraestructura/base-datos/prisma.js";
import type { BarberiaMensajeria, DirectorioBarberias } from "../../aplicacion/puertos/directorio-barberias.js";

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
