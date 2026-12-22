import { ErrorConflicto, ErrorDemasiadosIntentos, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { AutorizacionWhatsapp, AutorizadorWhatsapp, VinculosMetaWhatsapp } from "../../../application/bot-whatsapp/puertos/alta-whatsapp.js";
import { AJUSTES_WHATSAPP, conexionVigente, type AjustesWhatsapp, type ConexionWhatsapp, type ConexionesWhatsapp, type DatosConexionWhatsapp } from "../../../application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { Prisma, type ConexionWhatsapp as Fila } from "../generado/client.js";
import type { Actor } from "../../../application/compartido/seguridad/actor.js";
import type { BaseDatos } from "../prisma.js";
import type { CifradoTokenWhatsapp } from "./cifrado-token-whatsapp.js";
import { asegurarNumeroWhatsapp } from "./unicidad-numero-whatsapp.js";
import type { EstadoSincronizacion } from "../../../application/bot-whatsapp/puertos/sincronizacion-coex.js";

function aConexion(fila: Fila | null): ConexionWhatsapp | null {
  if (!fila) return null;
  const ajustes = fila.ajustes as Partial<AjustesWhatsapp>;
  const { tokenCifrado, sincronizacionCoex, solicitudesSyncCoex: _solicitudes, ...campos } = fila;
  return { ...campos, sincronizacionCoex: sincronizacionCoex as EstadoSincronizacion | null, origen: fila.origen === "meta" ? "meta" : "manual",
    desuscripcionPendiente: fila.origen === "meta" && !!fila.revocadaEn && !!tokenCifrado,
    credencialGuardada: !!tokenCifrado, ajustes: {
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
      select: { id: true, activa: true, conexionWhatsapp: { select: { phoneNumberId: true, revocadaEn: true } } },
    });
    return fila ? { barberiaId: fila.id, activa: fila.activa,
      tieneConexionDedicada: !!(fila.conexionWhatsapp?.phoneNumberId || fila.conexionWhatsapp?.revocadaEn) } : null;
  }

  async guardarAjustes(barberiaId: string, ajustes: AjustesWhatsapp) {
    await this.db.$transaction(async (tx) => {
      await bloquear(tx, "barberia", barberiaId);
      const previa = aConexion(await tx.conexionWhatsapp.findUnique({ where: { barberiaId } }));
      const datos = { ...ajustes, atencionHumana: ajustes.atencionHumana ?? previa?.ajustes.atencionHumana ?? false,
        transcribirVoz: ajustes.transcribirVoz ?? previa?.ajustes.transcribirVoz,
        botHabilitado: ajustes.botHabilitado ?? previa?.ajustes.botHabilitado ?? true,
        recordatorios: ajustes.recordatorios ?? previa?.ajustes.recordatorios ?? true,
        horasRecordatorio: ajustes.horasRecordatorio === undefined ? previa?.ajustes.horasRecordatorio : ajustes.horasRecordatorio,
        modalidad: ajustes.modalidad ?? previa?.ajustes.modalidad ?? "automatica",
        pausaMinutos: ajustes.pausaMinutos === undefined ? previa?.ajustes.pausaMinutos : ajustes.pausaMinutos,
        presentacion: ajustes.presentacion ?? previa?.ajustes.presentacion,
        reservarEnChat: ajustes.reservarEnChat ?? previa?.ajustes.reservarEnChat,
        plantillas: previa?.origen === "meta" ? previa.ajustes.plantillas : ajustes.plantillas };
      await tx.conexionWhatsapp.upsert({
        where: { barberiaId }, create: { barberiaId, ajustes: datos }, update: { ajustes: datos },
      });
    });
  }

  async conectar(barberiaId: string, datos: DatosConexionWhatsapp, verificadaEn: Date, token?: string) {
    const nuevaCredencial = token ? this.cifrar(token, barberiaId, datos.phoneNumberId) : undefined;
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
        const mismaCuenta = previo?.origen === "manual" && previo.phoneNumberId === datos.phoneNumberId && previo.wabaId === datos.wabaId;
        const tokenCifrado = nuevaCredencial ?? (mismaCuenta ? previo.tokenCifrado : null);
        await repo.upsert({
          where: { barberiaId }, create: { barberiaId, ...datos, verificadaEn, tokenCifrado },
          update: { ...datos, verificadaEn, revocadaEn: null, origen: "manual", coexistencia: false, tokenCifrado,
            suspendidaMetaEn: null, ultimoEventoMetaEn: null, coexistenciaAceptadaEn: null },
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

  async liberar(barberiaId: string, phoneNumberId: string, actor: Actor) {
    await this.db.$transaction(async (tx) => {
      await bloquear(tx, "barberia", barberiaId);
      const conexion = await tx.conexionWhatsapp.findUnique({ where: { barberiaId } });
      if (conexion?.phoneNumberId !== phoneNumberId) throw new ErrorConflicto("El número ya no está asignado a esta barbería.");
      if (!conexion.revocadaEn) throw new ErrorConflicto("Desvincula el número antes de liberarlo.");
      if (conexion.origen === "meta" && conexion.tokenCifrado) {
        throw new ErrorConflicto("Completa la desconexión de Meta antes de liberar el número.");
      }
      if (conexion.wabaId) await bloquear(tx, "waba", conexion.wabaId);
      await bloquear(tx, "numero", phoneNumberId);
      await tx.conexionWhatsapp.update({ where: { barberiaId }, data: {
        phoneNumberId: null, wabaId: null, numero: null, tokenCifrado: null, expiraEn: null, verificadaEn: null,
        origen: "manual", coexistencia: false, coexistenciaAceptadaEn: null, suspendidaMetaEn: null,
        ultimoEventoMetaEn: null, ultimaPlantillaEn: null,
        sincronizacionCoex: Prisma.DbNull, solicitudesSyncCoex: Prisma.DbNull,
        ajustes: { ...aConexion(conexion)!.ajustes, plantillas: AJUSTES_WHATSAPP.plantillas },
      } });
      await tx.barberia.updateMany({ where: { id: barberiaId, whatsappPhoneNumberId: phoneNumberId },
        data: { whatsappPhoneNumberId: null } });
      await tx.registroAuditoria.create({ data: {
        administradorId: actor.administradorId, ip: actor.ip, accion: "whatsapp.liberar-numero",
        entidad: "barberia", entidadId: barberiaId, barberiaId,
      } });
    });
  }

  async vincular(barberiaId: string, datos: AutorizacionWhatsapp, verificadaEn: Date,
    activar: () => Promise<"verificada" | "pin-requerido">, migrarManual: boolean) {
    const { token, registrada: _registrada, consentimiento, ...activos } = datos;
    const { wabaId, phoneNumberId } = activos;
    const tokenCifrado = this.cifrar(token, barberiaId, phoneNumberId);
    return this.db.$transaction(async (tx) => {
      await bloquear(tx, "barberia", barberiaId);
      await bloquear(tx, "waba", wabaId);
      await asegurarNumeroWhatsapp(tx, phoneNumberId, barberiaId);
      const repo = tx.conexionWhatsapp;
      const previo = await repo.findUnique({ where: { barberiaId } });
      if (previo?.origen === "manual" && previo.phoneNumberId && !previo.revocadaEn && !migrarManual) {
        throw new ErrorConflicto("La conexión manual está protegida. Solicita al superadmin una migración del mismo número.");
      }
      if (previo?.phoneNumberId && (!previo.revocadaEn || previo.tokenCifrado) &&
          (previo.phoneNumberId !== phoneNumberId || previo.wabaId !== wabaId)) {
        throw new ErrorConflicto("Desconecta la cuenta anterior antes de vincular otro número");
      }
      if (await repo.findFirst({ where: { barberiaId: { not: barberiaId }, wabaId } })) {
        throw new ErrorConflicto("La cuenta de Meta ya pertenece a otra barbería");
      }
      const cambios = { ...activos, tokenCifrado, verificadaEn, origen: "meta", revocadaEn: null,
        suspendidaMetaEn: null, ultimoEventoMetaEn: null,
        ...(consentimiento && (!previo?.coexistencia || previo.phoneNumberId !== phoneNumberId || previo.wabaId !== wabaId || !!previo.revocadaEn) && {
          sincronizacionCoex: { contactos: consentimiento.contactos ? "pendiente" : "no-autorizada",
            historial: consentimiento.historial ? "pendiente" : "no-autorizada" },
        }),
        ...(previo?.wabaId && previo.wabaId !== wabaId && {
          ajustes: { ...aConexion(previo)!.ajustes, plantillas: AJUSTES_WHATSAPP.plantillas },
        }) };
      // Los bloqueos reservan el número sin sustituir una conexión vigente mientras responde Graph.
      const estado = await activar();
      if (estado === "verificada") await repo.upsert({ where: { barberiaId }, create: { barberiaId, ...cambios }, update: cambios });
      return estado;
    }, { timeout: 28_000 });
  }

  async desvincular(barberiaId: string, revocadaEn: Date, desuscribir: AutorizadorWhatsapp["desuscribir"]) {
    return this.db.$transaction(async (tx) => {
      await bloquear(tx, "barberia", barberiaId);
      const repo = tx.conexionWhatsapp;
      const conexion = await repo.findUnique({ where: { barberiaId } });
      if (!conexion?.wabaId || !conexion.phoneNumberId || conexion.origen !== "meta" || !conexion.tokenCifrado) return "desconectada" as const;
      await bloquear(tx, "waba", conexion.wabaId);
      await repo.update({ where: { barberiaId }, data: { revocadaEn: conexion.revocadaEn ?? revocadaEn } });
      if (await repo.findFirst({ where: { wabaId: conexion.wabaId, barberiaId: { not: barberiaId }, revocadaEn: null, phoneNumberId: { not: null } } })) {
        await repo.update({ where: { barberiaId }, data: { tokenCifrado: null } });
        return "compartida" as const;
      }
      let resultado: "desconectada" | "compartida";
      try {
        const token = this.abrir(conexion);
        if (!token) return "pendiente-meta" as const;
        resultado = await desuscribir(conexion.wabaId, token, conexion.phoneNumberId);
      } catch {
        return "pendiente-meta" as const;
      }
      await repo.update({ where: { barberiaId }, data: { tokenCifrado: null } });
      return resultado;
    }, { timeout: 18_000 });
  }

  async tokenActivo(barberiaId: string, phoneNumberId: string) {
    const fila = await this.db.conexionWhatsapp.findFirst({
      where: { barberiaId, phoneNumberId, revocadaEn: null, suspendidaMetaEn: null, verificadaEn: { not: null },
        OR: [{ expiraEn: null }, { expiraEn: { gt: new Date() } }] },
    });
    return fila ? this.abrir(fila) : null;
  }

  async tokenManual(barberiaId: string, phoneNumberId: string, wabaId: string) {
    const fila = await this.db.conexionWhatsapp.findFirst({ where: { barberiaId, phoneNumberId, wabaId, origen: "manual", tokenCifrado: { not: null } } });
    if (!fila) return null;
    const token = this.abrir(fila);
    if (!token) throw new ErrorReglaNegocio("La credencial cifrada no está disponible. Registra un nuevo token de servicio.");
    return token;
  }

  async revocarCuentaMeta(wabaId: string, fecha: Date) {
    await this.db.$transaction(async (tx) => {
      await bloquear(tx, "waba", wabaId);
      const filas = await tx.conexionWhatsapp.findMany({
        where: { origen: "meta", wabaId, verificadaEn: { lte: fecha }, tokenCifrado: { not: null },
          OR: [{ ultimoEventoMetaEn: null }, { ultimoEventoMetaEn: { lte: fecha } }] },
        select: { barberiaId: true },
      });
      if (!filas.length) return;
      await tx.conexionWhatsapp.updateMany({ where: { barberiaId: { in: filas.map((x) => x.barberiaId) } },
        data: { revocadaEn: fecha, tokenCifrado: null } });
      await tx.registroAuditoria.createMany({ data: filas.map(({ barberiaId }) =>
        ({ accion: "whatsapp.revocacion-meta", entidad: "barberia", entidadId: barberiaId, barberiaId })) });
    });
  }

  async cicloCoexistencia(wabaId: string, fecha: Date, evento: "suspender" | "reconectar",
    comprobar?: (flujo: { wabaId: string; phoneNumberId: string; coexistencia: true }, token: string) => Promise<void>) {
    await this.db.$transaction(async (tx) => {
      await bloquear(tx, "waba", wabaId);
      const filas = await tx.conexionWhatsapp.findMany({ where: { wabaId, origen: "meta", coexistencia: true,
        revocadaEn: null, verificadaEn: { lte: fecha }, tokenCifrado: { not: null },
        OR: [{ ultimoEventoMetaEn: null }, { ultimoEventoMetaEn: { lte: fecha } }],
      } });
      for (const fila of filas) {
        if (evento === "suspender") {
          if (fila.ultimoEventoMetaEn && fila.ultimoEventoMetaEn >= fecha) continue;
          await tx.conexionWhatsapp.update({ where: { id: fila.id }, data: { suspendidaMetaEn: fecha, ultimoEventoMetaEn: fecha } });
        } else if (comprobar && fila.phoneNumberId && (!fila.ultimoEventoMetaEn || fila.ultimoEventoMetaEn < fecha || fila.suspendidaMetaEn) &&
          (!fila.expiraEn || fila.expiraEn > new Date())) {
          const token = this.abrir(fila);
          if (!token) continue;
          await comprobar({ wabaId, phoneNumberId: fila.phoneNumberId, coexistencia: true }, token);
          await tx.conexionWhatsapp.update({ where: { id: fila.id }, data: { suspendidaMetaEn: null, ultimoEventoMetaEn: fecha } });
        }
      }
    }, { timeout: 25_000 });
  }

  async credencialPlantillas(barberiaId: string) {
    const fila = await this.db.conexionWhatsapp.findUnique({ where: { barberiaId } });
    if (!fila || fila.origen !== "meta" || !fila.wabaId || !fila.phoneNumberId || !conexionVigente(fila, new Date())) {
      throw new ErrorReglaNegocio("Conecta una cuenta autorizada de Meta antes de administrar sus plantillas.");
    }
    if (await this.db.conexionWhatsapp.findFirst({ where: { wabaId: fila.wabaId, barberiaId: { not: barberiaId } } })) {
      throw new ErrorReglaNegocio("Una cuenta compartida requiere administrar las plantillas desde WhatsApp Manager.");
    }
    const token = this.abrir(fila);
    if (!token) throw new ErrorReglaNegocio("La autorización de Meta ya no está disponible.");
    return { phoneNumberId: fila.phoneNumberId, wabaId: fila.wabaId, token };
  }

  async asignarPlantillas(barberiaId: string, cuenta: { wabaId: string; phoneNumberId: string }, plantillas: AjustesWhatsapp["plantillas"]) {
    await this.db.$transaction(async (tx) => {
      await bloquear(tx, "barberia", barberiaId);
      const fila = await tx.conexionWhatsapp.findUnique({ where: { barberiaId } });
      if (!fila || fila.origen !== "meta" || fila.wabaId !== cuenta.wabaId || fila.phoneNumberId !== cuenta.phoneNumberId ||
          !conexionVigente(fila, new Date())) throw new ErrorConflicto("La conexión de Meta cambió. Recarga y vuelve a intentar.");
      await tx.conexionWhatsapp.update({ where: { barberiaId }, data: { ajustes: { ...aConexion(fila)!.ajustes, plantillas } } });
    });
  }

  async limitarCreacionPlantilla(barberiaId: string, cuenta: { wabaId: string; phoneNumberId: string }) {
    const ahora = new Date();
    const { count } = await this.db.conexionWhatsapp.updateMany({
      where: { barberiaId, wabaId: cuenta.wabaId, phoneNumberId: cuenta.phoneNumberId, origen: "meta", revocadaEn: null,
        OR: [{ ultimaPlantillaEn: null }, { ultimaPlantillaEn: { lte: new Date(ahora.getTime() - 30_000) } }] },
      data: { ultimaPlantillaEn: ahora },
    });
    if (!count) throw new ErrorDemasiadosIntentos("Espera antes de volver a enviar una plantilla.", 30);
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
