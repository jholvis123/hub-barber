import { ErrorConflicto } from "../../../domain/compartido/error-dominio.js";
import type { Prisma } from "../generado/client.js";

/** Serializa las altas del mismo número, incluso cuando una usa la ficha heredada. */
export async function asegurarNumeroWhatsapp(tx: Prisma.TransactionClient, phoneNumberId: string, barberiaId?: string) {
  const llave = `conexion-whatsapp:numero:${phoneNumberId}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`;
  const [conexion, legado] = await Promise.all([
    tx.conexionWhatsapp.findUnique({ where: { phoneNumberId }, select: { barberiaId: true } }),
    tx.barberia.findUnique({ where: { whatsappPhoneNumberId: phoneNumberId }, select: { id: true } }),
  ]);
  if ((conexion && conexion.barberiaId !== barberiaId) || (legado && legado.id !== barberiaId)) {
    throw new ErrorConflicto("El número de Meta ya pertenece a otra barbería");
  }
}
