import { ErrorConflicto, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { AutorizacionWhatsapp, AutorizadorWhatsapp, VinculosMetaWhatsapp } from "../../../application/bot-whatsapp/puertos/alta-whatsapp.js";
import { AJUSTES_WHATSAPP, type AjustesWhatsapp, type ConexionWhatsapp, type ConexionesWhatsapp, type DatosConexionWhatsapp } from "../../../application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import type { ConexionWhatsapp as Fila, Prisma } from "../generado/client.js";
import type { BaseDatos } from "../prisma.js";
import type { CifradoTokenWhatsapp } from "./cifrado-token-whatsapp.js";
import { asegurarNumeroWhatsapp } from "./unicidad-numero-whatsapp.js";

function aConexion(fila: Fila | null): ConexionWhatsapp | null {
  if (!fila) return null;
  const ajustes = fila.ajustes as Partial<AjustesWhatsapp>;
  const { tokenCifrado, ...campos } = fila;
  return { ...campos, origen: fila.origen === "meta" ? "meta" : "manual",
    desuscripcionPendiente: !!fila.revocadaEn && !!tokenCifrado, ajustes: {
    ...AJUSTES_WHATSAPP, ...ajustes,
    funciones: { ...AJUSTES_WHATSAPP.funciones, ...ajustes.funciones },
    plantillas: { ...AJUSTES_WHATSAPP.plantillas, ...ajustes.plantillas },
  } };
}

async function bloquear(tx: Prisma.TransactionClient, alcance: string, id: string) {
  const llave = `conexion-whatsapp:${alcance}:${id}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`;
}

export class ConexionesWhatsappPrisma implements ConexionesWhatsapp, VinculosMetaWhatsapp {
  constructor(private readonly db: BaseDatos, private readonly cifrado?: CifradoTokenWhatsapp) {}

  async porBarberia(barberiaId: string) {
    return aConexion(await this.db.conexionWhatsapp.findUnique({ where: { barberiaId } }));
  }

  async porNumero(phoneNumberId: string) {
    return aConexion(await this.db.conexionWhatsapp.findUnique({ where: { phoneNumberId } }));
  }

  async porNumeroLegado(phoneNumberId: string) {
    const fila = await this.db.barberia.findUnique({
      where: { whatsappPhoneNumberId: phoneNumberId },
      select: { id: true, activa: true, conexionWhatsapp: { select: { phoneNumberId: true } } },
    });
    return fila ? { barberiaId: fila.id, activa: fila.activa, tieneConexionDedicada: !!fila.conexionWhatsapp?.phoneNumberId } : null;
  }

  async guardarAjustes(barberiaId: string, ajustes: AjustesWhatsapp) {
    await this.db.conexionWhatsapp.upsert({
      where: { barberiaId }, create: { barberiaId, ajustes: { ...ajustes } }, update: { ajustes: { ...ajustes } },
    });
  }

  async conectar(barberiaId: string, datos: DatosConexionWhatsapp, verificadaEn: Date) {
    try {
      await this.db.$transaction(async (tx) => {
        await bloquear(tx, "barberia", barberiaId);
        await bloquear(tx, "waba", datos.wabaId);
        await asegurarNumeroWhatsapp(tx, datos.phoneNumberId, barberiaId);
        const repo = tx.conexionWhatsapp;
        const previo = await repo.findUnique({ where: { barberiaId } });
        if (previo?.origen === "meta" && previo.tokenCifrado) throw new ErrorConflicto("Desconecta primero la conexión autorizada en Meta");
        if (await repo.findFirst({ where: { barberiaId: { not: barberiaId }, wabaId: datos.wabaId, origen: "meta" } })) {
          throw new ErrorConflicto("La cuenta de Meta ya pertenece a otra barbería");
        }
        await repo.upsert({
          where: { barberiaId }, create: { barberiaId, ...datos, verificadaEn },
          update: { ...datos, verificadaEn, revocadaEn: null, origen: "manual", coexistencia: false, tokenCifrado: null },
        });
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        throw new ErrorConflicto("El número de Meta ya pertenece a otra conexión");
      }
      throw error;
    }
  }

  async revocar(barberiaId: string, revocadaEn: Date) {
    await this.db.$transaction(async (tx) => {
      await bloquear(tx, "barberia", barberiaId);
      const repo = tx.conexionWhatsapp;
      if ((await repo.findUnique({ where: { barberiaId } }))?.origen === "meta") {
        throw new ErrorReglaNegocio("Usa la desconexión de Meta para esta cuenta");
      }
      await repo.updateMany({ where: { barberiaId }, data: { revocadaEn } });
    });
  }

  async vincular(barberiaId: string, datos: AutorizacionWhatsapp, verificadaEn: Date, activar: () => Promise<void>) {
    const { token, registrada: _registrada, ...activos } = datos;
    const { wabaId, phoneNumberId } = activos;
    const tokenCifrado = this.cifrar(token, barberiaId, phoneNumberId);
    await this.db.$transaction(async (tx) => {
      await bloquear(tx, "barberia", barberiaId);
      await bloquear(tx, "waba", wabaId);
      await asegurarNumeroWhatsapp(tx, phoneNumberId, barberiaId);
      const repo = tx.conexionWhatsapp;
      const previo = await repo.findUnique({ where: { barberiaId } });
      if (previo?.phoneNumberId && (!previo.revocadaEn || previo.tokenCifrado) &&
          (previo.phoneNumberId !== phoneNumberId || previo.wabaId !== wabaId)) {
        throw new ErrorConflicto("Desconecta la cuenta anterior antes de vincular otro número");
      }
      if (await repo.findFirst({ where: { barberiaId: { not: barberiaId }, wabaId } })) {
        throw new ErrorConflicto("La cuenta de Meta ya pertenece a otra barbería");
      }
      const cambios = { ...activos, tokenCifrado, verificadaEn, origen: "meta", revocadaEn: null };
      // Reclama el número único antes de cualquier efecto externo. Si falla Meta no se publica el vínculo.
      await repo.upsert({ where: { barberiaId }, create: { barberiaId, ...cambios }, update: cambios });
      await activar();
    }, { timeout: 12_000 });
  }

  async desvincular(barberiaId: string, revocadaEn: Date, desuscribir: AutorizadorWhatsapp["desuscribir"]) {
    return this.db.$transaction(async (tx) => {
      await bloquear(tx, "barberia", barberiaId);
      const repo = tx.conexionWhatsapp;
      const conexion = await repo.findUnique({ where: { barberiaId } });
      if (!conexion?.wabaId || conexion.origen !== "meta" || !conexion.tokenCifrado) return "desconectada" as const;
      await bloquear(tx, "waba", conexion.wabaId);
      await repo.update({ where: { barberiaId }, data: { revocadaEn: conexion.revocadaEn ?? revocadaEn } });
      try {
        const token = this.abrir(conexion);
        if (!token) return "pendiente-meta" as const;
        await desuscribir(conexion.wabaId, token);
      } catch {
        return "pendiente-meta" as const;
      }
      await repo.update({ where: { barberiaId }, data: { tokenCifrado: null } });
      return "desconectada" as const;
    }, { timeout: 8000 });
  }

  async tokenActivo(barberiaId: string, phoneNumberId: string) {
    const fila = await this.db.conexionWhatsapp.findFirst({
      where: { barberiaId, phoneNumberId, origen: "meta", revocadaEn: null, verificadaEn: { not: null },
        OR: [{ expiraEn: null }, { expiraEn: { gt: new Date() } }] },
    });
    return fila ? this.abrir(fila) : null;
  }

  private cifrar(token: string, barberiaId: string, phoneNumberId: string) {
    if (!this.cifrado) throw new ErrorReglaNegocio("BarberHub no configuró el cifrado de credenciales de Meta");
    return this.cifrado.cifrar(token, `${barberiaId}:${phoneNumberId}`);
  }

  private abrir(fila: Fila) {
    if (!fila.tokenCifrado) return null;
    if (!this.cifrado) throw new ErrorReglaNegocio("BarberHub no configuró el cifrado de credenciales de Meta");
    return this.cifrado.descifrar(fila.tokenCifrado, `${fila.barberiaId}:${fila.phoneNumberId}`);
  }
}
