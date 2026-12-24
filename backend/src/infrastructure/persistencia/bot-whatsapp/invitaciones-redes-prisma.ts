import type { InvitacionesRedes } from "../../../application/bot-whatsapp/puertos/invitaciones-redes.js";
import type { BaseDatos } from "../prisma.js";

export class InvitacionesRedesPrisma implements InvitacionesRedes {
  constructor(private readonly db: BaseDatos) {}

  async reclamar(barberiaId: string, telefono: string, ahora: Date, desde: Date): Promise<boolean> {
    // Un solo UPDATE condicionado: la base decide quién gana si llegan dos confirmaciones juntas.
    const { count } = await this.db.cliente.updateMany({
      where: { barberiaId, telefono, OR: [{ redesInvitadoEn: null }, { redesInvitadoEn: { lt: desde } }] },
      data: { redesInvitadoEn: ahora },
    });
    return count === 1;
  }

  async liberar(barberiaId: string, telefono: string, ahora: Date): Promise<void> {
    await this.db.cliente.updateMany({ where: { barberiaId, telefono, redesInvitadoEn: ahora }, data: { redesInvitadoEn: null } });
  }
}
