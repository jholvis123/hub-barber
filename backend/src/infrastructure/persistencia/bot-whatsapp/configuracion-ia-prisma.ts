import { MODELOS_IA, type ConfiguracionIa, type ConfiguracionesIa, type ProveedorIa } from "../../../application/bot-whatsapp/puertos/configuracion-ia.js";
import type { Actor } from "../../../application/compartido/seguridad/actor.js";
import { ErrorConflicto, ErrorDemasiadosIntentos, ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import type { BaseDatos } from "../prisma.js";

export class ConfiguracionIaPrisma implements ConfiguracionesIa {
  constructor(private readonly db: BaseDatos) {}

  async leer(barberiaId: string): Promise<ConfiguracionIa | null> {
    const fila = await this.db.configuracionIaWhatsapp.findUnique({ where: { barberiaId } });
    if (!fila || !Object.hasOwn(MODELOS_IA, fila.proveedor)) return null;
    const { barberiaId: _id, ultimaPrueba: _ultimaPrueba, proveedor, ...datos } = fila;
    return { ...datos, proveedor: proveedor as ProveedorIa };
  }

  async actualizar(barberiaId: string, version: number, datos: Partial<Omit<ConfiguracionIa, "version">>, actor: Actor, accion: string) {
    await this.db.$transaction(async (tx) => {
      const existe = await tx.barberia.findUnique({ where: { id: barberiaId }, select: { id: true } });
      if (!existe) throw new ErrorNoEncontrado("Barbería no encontrada");
      await tx.configuracionIaWhatsapp.createMany({ data: { barberiaId }, skipDuplicates: true });
      const resultado = await tx.configuracionIaWhatsapp.updateMany({
        where: { barberiaId, version }, data: { ...datos, version: { increment: 1 } },
      });
      if (!resultado.count) throw new ErrorConflicto("La configuración cambió. Recarga antes de guardar.");
      if (datos.memoriaHoras !== undefined) {
        await tx.$executeRaw`UPDATE conversaciones_whatsapp
          SET expira_en = LEAST(expira_en, actualizado_en + ${datos.memoriaHoras} * interval '1 hour')
          WHERE barberia_id = ${barberiaId}::uuid AND canal LIKE 'meta:%'
          AND expira_en > actualizado_en + ${datos.memoriaHoras} * interval '1 hour'`;
      }
      await tx.registroAuditoria.create({ data: {
        administradorId: actor.administradorId, ip: actor.ip, accion, entidad: "barberia", entidadId: barberiaId, barberiaId,
      } });
    });
  }

  async reservarPrueba(barberiaId: string, version: number, fecha: Date, actor: Actor) {
    await this.db.$transaction(async (tx) => {
      const resultado = await tx.configuracionIaWhatsapp.updateMany({
        where: { barberiaId, version, OR: [{ ultimaPrueba: null }, { ultimaPrueba: { lte: new Date(fecha.getTime() - 60_000) } }] },
        data: { ultimaPrueba: fecha },
      });
      if (!resultado.count) throw new ErrorDemasiadosIntentos("Espera un minuto antes de volver a probar la credencial.", 60);
      await tx.registroAuditoria.create({ data: {
        administradorId: actor.administradorId, ip: actor.ip, accion: "ia.probar", entidad: "barberia", entidadId: barberiaId, barberiaId,
      } });
    });
  }

  async resultadoPrueba(barberiaId: string, version: number, verificada: boolean) {
    await this.db.configuracionIaWhatsapp.updateMany({
      where: { barberiaId, version }, data: { verificada, ...(!verificada && { datosReales: false }) },
    });
  }

  async bloquear(barberiaId: string, version: number, bloqueoHasta: Date) {
    await this.db.configuracionIaWhatsapp.updateMany({ where: { barberiaId, version }, data: { bloqueoHasta } });
  }
}
