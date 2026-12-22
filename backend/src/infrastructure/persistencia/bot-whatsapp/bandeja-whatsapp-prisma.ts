import type { BandejaWhatsappRepo, ClaveAtencion, EventoEntrega, EventoHumano, HiloWhatsapp, MinutosPausa } from "../../../application/bot-whatsapp/puertos/atencion-whatsapp.js";
import { ErrorConflicto, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { Prisma } from "../generado/client.js";
import type { BaseDatos } from "../prisma.js";

const ordenEntrega = { sent: 1, failed: 2, delivered: 3, read: 4 };

function llave(clave: ClaveAtencion) {
  const { barberiaId, phoneNumberId, destinatario } = clave;
  return { barberiaId, phoneNumberId, destinatario };
}

function mensajes(clave: ClaveAtencion) {
  return { barberiaId: clave.barberiaId, phoneNumberId: clave.phoneNumberId, telefono: clave.destinatario };
}

export async function bloquearHiloWhatsapp(tx: Prisma.TransactionClient, clave: ClaveAtencion) {
  const id = `atencion-whatsapp:${clave.barberiaId}:${clave.phoneNumberId}:${clave.destinatario}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 0))`;
}

async function tocar(tx: Pick<BaseDatos, "hiloWhatsapp">, clave: ClaveAtencion, ahora: Date) {
  const datos = llave(clave);
  const hilo = await tx.hiloWhatsapp.upsert({
    where: { barberiaId_phoneNumberId_destinatario: datos }, create: { ...datos, actividadEn: ahora }, update: {},
  });
  if (hilo.actividadEn < ahora) {
    await tx.hiloWhatsapp.updateMany({ where: { id: hilo.id, actividadEn: { lt: ahora } }, data: { actividadEn: ahora } });
  }
  return hilo;
}

export class BandejaWhatsappPrisma implements BandejaWhatsappRepo {
  constructor(private readonly db: BaseDatos) {}

  async identificar(clave: ClaveAtencion, bsuid?: string) {
    if (!bsuid) return clave.destinatario;
    const ambito = { barberiaId: clave.barberiaId, phoneNumberId: clave.phoneNumberId, bsuid };
    const where = { barberiaId_phoneNumberId_bsuid: ambito };
    if (clave.destinatario === bsuid) return (await this.db.identidadWhatsapp.findUnique({ where }))?.telefono ?? bsuid;
    return this.db.$transaction(async (tx) => {
      const id = `identidad-whatsapp:${ambito.barberiaId}:${ambito.phoneNumberId}:${bsuid}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 0))`;
      const previa = await tx.identidadWhatsapp.findUnique({ where });
      if (previa) return clave.destinatario; // No une dos teléfonos ante cambios de identidad.
      const alternativa = { ...clave, destinatario: bsuid };
      await bloquearHiloWhatsapp(tx, clave);
      await bloquearHiloWhatsapp(tx, alternativa);
      await tx.identidadWhatsapp.create({ data: { ...ambito, telefono: clave.destinatario } });
      const anterior = await tx.hiloWhatsapp.findUnique({ where: { barberiaId_phoneNumberId_destinatario: llave(alternativa) } });
      if (!anterior) return clave.destinatario;
      const actual = await tocar(tx, clave, anterior.actividadEn);
      await tx.hiloWhatsapp.update({ where: { id: actual.id }, data: {
        revision: { increment: 1 }, humana: actual.humana || anterior.humana, solicitada: actual.solicitada || anterior.solicitada,
        pausaHasta: +(actual.pausaHasta ?? 0) >= +(anterior.pausaHasta ?? 0) ? actual.pausaHasta : anterior.pausaHasta,
        decisionEn: +(actual.decisionEn ?? 0) >= +(anterior.decisionEn ?? 0) ? actual.decisionEn : anterior.decisionEn,
        turnosRecientes: [...actual.turnosRecientes, ...anterior.turnosRecientes].sort((a, b) => +b - +a).slice(0, 5),
        incidentesRecientes: [...actual.incidentesRecientes, ...anterior.incidentesRecientes].sort((a, b) => +b - +a).slice(0, 3),
        pausaAbusoHasta: +(actual.pausaAbusoHasta ?? 0) >= +(anterior.pausaAbusoHasta ?? 0) ? actual.pausaAbusoHasta : anterior.pausaAbusoHasta,
        avisoLimiteEn: +(actual.avisoLimiteEn ?? 0) >= +(anterior.avisoLimiteEn ?? 0) ? actual.avisoLimiteEn : anterior.avisoLimiteEn,
        ultimoEventoBotEn: +(actual.ultimoEventoBotEn ?? 0) >= +(anterior.ultimoEventoBotEn ?? 0) ? actual.ultimoEventoBotEn : anterior.ultimoEventoBotEn,
        diaIa: +(actual.diaIa ?? 0) >= +(anterior.diaIa ?? 0) ? actual.diaIa : anterior.diaIa,
        consultasIa: +(actual.diaIa ?? 0) === +(anterior.diaIa ?? 0) ? actual.consultasIa + anterior.consultasIa
          : +(actual.diaIa ?? 0) > +(anterior.diaIa ?? 0) ? actual.consultasIa : anterior.consultasIa,
      } });
      await tx.mensajeWhatsapp.updateMany({ where: mensajes(alternativa), data: { telefono: clave.destinatario } });
      await tx.hiloWhatsapp.delete({ where: { id: anterior.id } });
      return clave.destinatario;
    }, { timeout: 25_000 });
  }

  tocar(clave: ClaveAtencion, ahora: Date) {
    return tocar(this.db, clave, ahora);
  }

  async eco(clave: ClaveAtencion, evento: EventoHumano, pausa: 15 | 30 | 60 | null | undefined) {
    await this.db.$transaction(async (tx) => {
      await bloquearHiloWhatsapp(tx, clave);
      const { count } = await tx.mensajeWhatsapp.createMany({ skipDuplicates: true, data: {
        ...mensajes(clave), direccion: "SALIENTE", waMessageId: evento.id, tipo: evento.tipo,
        origenAtencion: "humano-app", eventoEn: evento.fecha, contenido: { texto: evento.texto },
      } });
      if (!count) return;
      const hilo = await tocar(tx, clave, evento.fecha);
      if (hilo.decisionEn && evento.fecha <= hilo.decisionEn) return;
      if (pausa === undefined && !hilo.solicitada) return;
      await tx.hiloWhatsapp.update({ where: { id: hilo.id }, data: {
        solicitada: false, decisionEn: evento.fecha,
        ...(pausa !== undefined && {
          revision: { increment: 1 },
          humana: hilo.humana || pausa === null,
          pausaHasta: pausa === null ? null : new Date(evento.fecha.getTime() + pausa * 60_000),
        }),
      } });
    }, { timeout: 25_000 });
  }

  async entrega(clave: Omit<ClaveAtencion, "destinatario">, evento: EventoEntrega) {
    const orden = ordenEntrega[evento.estado];
    await this.db.$executeRaw`INSERT INTO entregas_whatsapp (barberia_id, phone_number_id, wa_message_id, estado, orden, codigo)
      VALUES (${clave.barberiaId}::uuid, ${clave.phoneNumberId}, ${evento.id}, ${evento.estado}, ${orden}, ${evento.codigo})
      ON CONFLICT (barberia_id, phone_number_id, wa_message_id)
      DO UPDATE SET estado = EXCLUDED.estado, orden = EXCLUDED.orden, codigo = EXCLUDED.codigo
      WHERE entregas_whatsapp.orden < EXCLUDED.orden`;
  }

  conHilo<T>(clave: ClaveAtencion, ejecutar: (hilo: HiloWhatsapp) => Promise<T>) {
    return this.db.$transaction(async (tx) => {
      await bloquearHiloWhatsapp(tx, clave);
      const hilo = await tx.hiloWhatsapp.findUnique({ where: { barberiaId_phoneNumberId_destinatario: llave(clave) } });
      return hilo ? ejecutar(hilo) : undefined;
    }, { timeout: 20_000 });
  }

  async decidir(clave: ClaveAtencion, accion: "pedir" | "pausar" | "reanudar", ahora: Date, minutos?: MinutosPausa) {
    await this.db.$transaction(async (tx) => {
      await bloquearHiloWhatsapp(tx, clave);
      const hilo = await tocar(tx, clave, ahora);
      await tx.hiloWhatsapp.update({ where: { id: hilo.id }, data: {
        humana: accion !== "reanudar" && (minutos === undefined || hilo.humana),
        solicitada: accion === "pedir" || (minutos !== undefined && hilo.solicitada),
        pausaHasta: minutos === undefined ? null : new Date(ahora.getTime() + minutos * 60_000),
        decisionEn: ahora, revision: { increment: 1 },
      } });
    }, { timeout: 25_000 });
  }

  async anotarEspera(clave: ClaveAtencion, ahora: Date) {
    const d = llave(clave);
    return await this.db.$executeRaw`UPDATE hilos_whatsapp SET aviso_espera_en = ${ahora}
      WHERE barberia_id = ${d.barberiaId}::uuid AND phone_number_id = ${d.phoneNumberId} AND destinatario = ${d.destinatario}
        AND (aviso_espera_en IS NULL OR decision_en IS NULL OR aviso_espera_en < decision_en)` > 0;
  }

  async avisar(clave: ClaveAtencion, ahora: Date) {
    await this.db.$transaction(async (tx) => {
      await bloquearHiloWhatsapp(tx, clave);
      const hilo = await tocar(tx, clave, ahora);
      await tx.hiloWhatsapp.update({ where: { id: hilo.id }, data: { solicitada: true } });
    }, { timeout: 25_000 });
  }

  async porId(ambito: Omit<ClaveAtencion, "destinatario">, id: string) {
    const hilo = await this.db.hiloWhatsapp.findFirst({ where: { ...ambito, id } });
    return hilo ? (await this.conNombres(ambito, [hilo]))[0]! : null;
  }

  async listar(ambito: Omit<ClaveAtencion, "destinatario">, despues?: string) {
    if (despues && !await this.db.hiloWhatsapp.findFirst({ where: { ...ambito, id: despues }, select: { id: true } })) {
      throw new ErrorReglaNegocio("La página de conversaciones ya no está disponible.");
    }
    const filas = await this.db.hiloWhatsapp.findMany({ where: ambito,
      orderBy: [{ solicitada: "desc" }, { actividadEn: "desc" }, { id: "asc" }], take: 61,
      ...(despues && { cursor: { id: despues }, skip: 1 }) });
    const hilos = await this.conNombres(ambito, filas.slice(0, 60));
    return { hilos, siguiente: filas.length > 60 ? hilos.at(-1)!.id : null };
  }

  private async conNombres(ambito: Omit<ClaveAtencion, "destinatario">, hilos: HiloWhatsapp[]) {
    if (!hilos.length) return hilos;
    const vigente = await this.db.conexionWhatsapp.findFirst({ where: { ...ambito, coexistencia: true, revocadaEn: null },
      select: { sincronizacionCoex: true } });
    const estado = vigente?.sincronizacionCoex as { contactos?: string } | null;
    if (!estado?.contactos || estado.contactos === "no-autorizada") return hilos;
    const contactos = await this.db.contactoCoexistencia.findMany({ where: { ...ambito, eliminado: false,
      identidad: { in: hilos.map((h) => h.destinatario) } } });
    const nombre = new Map(contactos.map((c) => [c.identidad, c.nombre]));
    return hilos.map((h) => ({ ...h, nombre: nombre.get(h.destinatario) }));
  }

  pendientes(ambito: Omit<ClaveAtencion, "destinatario">) {
    return this.db.hiloWhatsapp.count({ where: { ...ambito, solicitada: true } });
  }

  async historial(clave: ClaveAtencion, antes?: string) {
    const where = mensajes(clave);
    if (antes && !await this.db.mensajeWhatsapp.findFirst({ where: { ...where, id: antes }, select: { id: true } })) {
      throw new ErrorReglaNegocio("La página de mensajes ya no está disponible.");
    }
    const filas = await this.db.mensajeWhatsapp.findMany({ where,
      orderBy: [{ creadoEn: "desc" }, { id: "desc" }], take: 51,
      ...(antes && { cursor: { id: antes }, skip: 1 }),
    });
    const visible = filas.slice(0, 50);
    const entregas = await this.db.entregaWhatsapp.findMany({ where: {
      barberiaId: clave.barberiaId, phoneNumberId: clave.phoneNumberId, waMessageId: { in: visible.flatMap((m) => m.waMessageId ?? []) },
    } });
    const porMensaje = new Map(entregas.map((e) => [e.waMessageId, e]));
    return {
      anterior: filas.length > 50 ? visible.at(-1)!.id : null,
      mensajes: visible.reverse().map((m) => {
        const contenido = m.contenido as { texto?: string | null; cuerpo?: string; nombre?: string };
        const entrega = m.direccion === "SALIENTE" && m.waMessageId ? porMensaje.get(m.waMessageId) : null;
        return { id: m.id, origen: m.origenAtencion ?? (m.direccion === "ENTRANTE" ? "cliente" : "automatico"),
          texto: contenido.texto || contenido.cuerpo || contenido.nombre || "Mensaje sin vista de texto",
          fecha: m.eventoEn ?? m.creadoEn, estado: entrega?.estado ?? m.estadoEnvio ?? (m.direccion === "SALIENTE" && m.waMessageId ? "aceptado" : null),
          codigo: entrega?.codigo ?? null };
      }),
    };
  }

  async enviarManual(clave: ClaveAtencion, operacion: string, texto: string, enviar: () => Promise<{ waMessageId: string | null }>) {
    const datos = mensajes(clave);
    const reservada = await this.db.$transaction(async (tx) => {
      await bloquearHiloWhatsapp(tx, clave);
      const anterior = await tx.mensajeWhatsapp.findUnique({ where: { id: operacion }, select: { barberiaId: true, phoneNumberId: true, telefono: true } });
      if (anterior) {
        if (anterior.barberiaId !== datos.barberiaId || anterior.phoneNumberId !== datos.phoneNumberId || anterior.telefono !== datos.telefono) {
          throw new ErrorConflicto("La operación ya existe.");
        }
        return false;
      }
      const ahora = new Date();
      const hilo = await tocar(tx, clave, ahora);
      await tx.hiloWhatsapp.update({ where: { id: hilo.id }, data: {
        humana: true, solicitada: false, pausaHasta: null, decisionEn: ahora, revision: { increment: 1 },
      } });
      await tx.mensajeWhatsapp.create({ data: { ...datos, id: operacion, direccion: "SALIENTE", tipo: "texto",
        origenAtencion: "humano-panel", estadoEnvio: "enviando", contenido: { texto } } });
      return true;
    }, { timeout: 25_000 });
    if (!reservada) return;
    try {
      const { waMessageId } = await enviar();
      await this.db.mensajeWhatsapp.update({ where: { id: operacion }, data: { waMessageId, estadoEnvio: waMessageId ? "aceptado" : "sin-confirmar" } });
    } catch (error) {
      const rechazo = error instanceof ErrorReglaNegocio || (error instanceof Error && "estadoHttp" in error && typeof error.estadoHttp === "number" && error.estadoHttp < 500);
      await this.db.mensajeWhatsapp.update({ where: { id: operacion }, data: { estadoEnvio: rechazo ? "failed" : "sin-confirmar" } });
      if (error instanceof ErrorReglaNegocio) throw error;
      throw new ErrorReglaNegocio(rechazo ? "Meta rechazó el mensaje. Revisa el estado del número y la ventana de atención."
        : "No se confirmó el envío. Comprueba la conversación antes de repetirlo.");
    }
  }
}
