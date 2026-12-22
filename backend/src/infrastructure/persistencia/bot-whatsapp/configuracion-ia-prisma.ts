import { CREDENCIAL_VACIA, MODELOS_IA, type ConfiguracionIa, type ConfiguracionesIa, type ProveedorIa } from "../../../application/bot-whatsapp/puertos/configuracion-ia.js";
import type { ProveedorConversacion } from "../../../application/bot-whatsapp/puertos/catalogo-modelos-ia.js";
import type { MotivoReglasIa } from "../../../application/bot-whatsapp/puertos/proteccion-chat-whatsapp.js";
import type { Actor } from "../../../application/compartido/seguridad/actor.js";
import { ErrorConflicto, ErrorDemasiadosIntentos, ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import type { BaseDatos } from "../prisma.js";

export class ConfiguracionIaPrisma implements ConfiguracionesIa {
  constructor(private readonly db: BaseDatos) {}

  async leer(barberiaId: string, solicitado?: ProveedorIa): Promise<ConfiguracionIa | null> {
    const fila = await this.db.configuracionIaWhatsapp.findUnique({ where: { barberiaId },
      include: { credenciales: { where: solicitado ? { proveedor: solicitado } : {} } } });
    if (!fila || !Object.hasOwn(MODELOS_IA, fila.proveedor)) return null;
    const { barberiaId: _id, credenciales, proveedor, modeloActivo, ...datos } = fila;
    const elegido = solicitado ?? proveedor as ProveedorIa;
    const c = credenciales.find((credencial) => credencial.proveedor === elegido);
    const modelo = (solicitado ? null : modeloActivo) ?? c?.modelo ?? MODELOS_IA[elegido];
    const coincide = c?.modelo === modelo;
    return { ...datos, ...CREDENCIAL_VACIA, proveedor: elegido, modelo,
      ...(c && { claveCifrada: c.claveCifrada, cuentaId: c.cuentaId, verificada: coincide && c.verificada,
        datosReales: coincide && c.datosReales, vozAutorizada: c.vozAutorizada, bloqueoHasta: c.bloqueoHasta, ultimoError: c.ultimoError }) };
  }

  async listarCredenciales(barberiaId: string) {
    const filas = await this.db.credencialIaWhatsapp.findMany({ where: { barberiaId } });
    return filas.filter(({ proveedor }) => proveedor !== "reglas" && Object.hasOwn(MODELOS_IA, proveedor))
      .map((c) => ({ ...c, proveedor: c.proveedor as ProveedorConversacion }));
  }

  async seleccionar(barberiaId: string, version: number, proveedor: ProveedorIa, modelo: string | null, actor: Actor) {
    await this.db.$transaction(async (tx) => {
      const actualizado = await tx.configuracionIaWhatsapp.updateMany({
        where: { barberiaId, version, ...(proveedor !== "reglas" && {
          credenciales: { some: { proveedor, modelo: modelo!, verificada: true, claveCifrada: { not: null } } },
        }) },
        data: { proveedor, modeloActivo: modelo, activa: proveedor !== "reglas", version: { increment: 1 } },
      });
      if (!actualizado.count) throw new ErrorConflicto("Cambió la configuración o la verificación de la conexión. Recarga antes de seleccionar.");
      await tx.registroAuditoria.create({ data: {
        administradorId: actor.administradorId, ip: actor.ip, accion: "ia.seleccionar-whatsapp",
        entidad: "barberia", entidadId: barberiaId, barberiaId,
      } });
    });
  }

  async actualizar(barberiaId: string, version: number, datos: Partial<Omit<ConfiguracionIa, "version">>, actor: Actor, accion: string,
    destino?: ProveedorConversacion) {
    await this.db.$transaction(async (tx) => {
      const { modelo, claveCifrada, cuentaId, verificada, datosReales, vozAutorizada, bloqueoHasta, ultimoError, ...ajustes } = datos;
      const existe = await tx.barberia.findUnique({ where: { id: barberiaId }, select: { id: true } });
      if (!existe) throw new ErrorNoEncontrado("Barbería no encontrada");
      await tx.configuracionIaWhatsapp.createMany({ data: { barberiaId }, skipDuplicates: true });
      const resultado = await tx.configuracionIaWhatsapp.updateMany({
        where: { barberiaId, version }, data: { ...ajustes,
          ...(datos.proveedor !== undefined && { modeloActivo: modelo }), version: { increment: 1 } },
      });
      if (!resultado.count) throw new ErrorConflicto("La configuración cambió. Recarga antes de guardar.");
      const proveedor = destino ?? datos.proveedor ?? (await tx.configuracionIaWhatsapp.findUniqueOrThrow({ where: { barberiaId } })).proveedor as ProveedorIa;
      const cambios = { modelo: modelo ?? undefined, claveCifrada, cuentaId, verificada, datosReales, vozAutorizada, bloqueoHasta, ultimoError };
      if (proveedor !== "reglas" && Object.values(cambios).some((dato) => dato !== undefined)) {
        const where = { barberiaId_proveedor: { barberiaId, proveedor } };
        if (accion === "ia.eliminar-clave") await tx.credencialIaWhatsapp.deleteMany({ where: where.barberiaId_proveedor });
        else if (datosReales === true || vozAutorizada === true) {
          const aprobada = await tx.credencialIaWhatsapp.updateMany({
            where: { ...where.barberiaId_proveedor, verificada: true, claveCifrada: { not: null } }, data: { datosReales, vozAutorizada },
          });
          if (!aprobada.count) throw new ErrorConflicto("La verificación cambió antes de aprobar la credencial.");
        }
        else await tx.credencialIaWhatsapp.upsert({ where, update: cambios,
          create: { ...cambios, barberiaId, proveedor, modelo: modelo ?? MODELOS_IA[proveedor] } });
      }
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

  async reservarPrueba(barberiaId: string, version: number, fecha: Date, actor: Actor, proveedor: ProveedorConversacion) {
    await this.db.$transaction(async (tx) => {
      await tx.configuracionIaWhatsapp.updateMany({ where: { barberiaId, version }, data: { version } });
      const resultado = await tx.credencialIaWhatsapp.updateMany({
        where: { barberiaId, proveedor, configuracion: { version }, OR: [{ ultimaPrueba: null }, { ultimaPrueba: { lte: new Date(fecha.getTime() - 60_000) } }] },
        data: { ultimaPrueba: fecha },
      });
      if (!resultado.count) throw new ErrorDemasiadosIntentos("Espera un minuto antes de volver a probar la credencial.", 60);
      await tx.registroAuditoria.create({ data: {
        administradorId: actor.administradorId, ip: actor.ip, accion: "ia.probar", entidad: "barberia", entidadId: barberiaId, barberiaId,
      } });
    });
  }

  async resultadoPrueba(barberiaId: string, version: number, proveedor: ProveedorConversacion,
    resultado: { verificada?: boolean; error?: MotivoReglasIa }) {
    await this.db.$transaction(async (tx) => {
      const vigente = await tx.configuracionIaWhatsapp.updateMany({ where: { barberiaId, version }, data: { version } });
      if (!vigente.count) return;
      await tx.credencialIaWhatsapp.updateMany({ where: { barberiaId, proveedor },
        data: { verificada: resultado.verificada, ultimoError: resultado.error ?? null,
          ...(resultado.verificada === false && { datosReales: false, vozAutorizada: false }), ...(resultado.verificada && { bloqueoHasta: null }) } });
    });
  }

  async bloquear(barberiaId: string, version: number, proveedor: ProveedorConversacion, bloqueoHasta: Date, ultimoError: MotivoReglasIa) {
    await this.db.$transaction(async (tx) => {
      const vigente = await tx.configuracionIaWhatsapp.updateMany({ where: { barberiaId, version }, data: { version } });
      if (!vigente.count) return;
      await tx.credencialIaWhatsapp.updateMany({ where: { barberiaId, proveedor },
        data: { bloqueoHasta, ultimoError, ...(ultimoError === "credencial" && { verificada: false, datosReales: false, vozAutorizada: false }) } });
    });
  }
}
