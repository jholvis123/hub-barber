import type { ClaveConversacion, ConversacionesWhatsapp, EstadoConversacion, RespuestaConversacion, TurnoConversacional } from "../../../application/bot-whatsapp/puertos/conversaciones-whatsapp.js";
import type { Actor } from "../../../application/compartido/seguridad/actor.js";
import { ErrorConflicto, ErrorNoAutorizado, ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import type { BaseDatos } from "../prisma.js";
import { bloquearHiloWhatsapp } from "./bandeja-whatsapp-prisma.js";

const HORA = 3_600_000;
const BLOQUEO_MS = 60_000;
const DESCARTADA: RespuestaConversacion = { estado: { paso: "menu" }, texto: "", silenciar: true };

function estadoJson(estado: Omit<EstadoConversacion, "turnos">) {
  return { ...estado, memoria: { ...estado.memoria }, opciones: estado.opciones?.map(({ id, texto }) => ({ id, texto })) ?? [] };
}

export class ConversacionesWhatsappPrisma implements ConversacionesWhatsapp {
  constructor(private readonly db: BaseDatos) {}

  async procesar(clave: ClaveConversacion, ahora: Date, decidir: (estado: EstadoConversacion) => Promise<RespuestaConversacion>, horas = 24) {
    const repo = this.db.conversacionWhatsapp;
    const expiraEn = new Date(+ahora + horas * HORA);
    await repo.createMany({ skipDuplicates: true, data: { ...clave, actualizadoEn: ahora, expiraEn, estado: { paso: "menu" } } });
    const inicioBloqueo = new Date();
    const bloqueoHasta = new Date(inicioBloqueo.getTime() + BLOQUEO_MS);
    const tomado = await repo.updateMany({
      where: { ...clave, OR: [{ bloqueoHasta: null }, { bloqueoHasta: { lte: inicioBloqueo } }] }, data: { bloqueoHasta },
    });
    if (!tomado.count) return DESCARTADA;
    // No mantiene una conexión PostgreSQL ocupada durante la llamada externa.
    const bloqueo = { ...clave, bloqueoHasta };
    try {
      const fila = await repo.findUniqueOrThrow({ where: { barberiaId_canal_interlocutor: clave } });
      const previo: EstadoConversacion = fila.expiraEn && fila.expiraEn > ahora && +fila.actualizadoEn + horas * HORA > +ahora
        ? { ...fila.estado as unknown as EstadoConversacion, turnos: Array.isArray(fila.turnos) ? fila.turnos as unknown as TurnoConversacional[] : [] }
        : { paso: "menu" };
      const respuesta = await decidir(previo);
      if (respuesta.silenciar || bloqueoHasta <= new Date()) {
        await repo.updateMany({ where: bloqueo, data: { bloqueoHasta: null } });
        return DESCARTADA;
      }
      const { turnos, ...estado } = respuesta.estado;
      const escritura = await repo.updateMany({ where: bloqueo, data: { estado: estadoJson(estado), turnos: turnos?.map((turno) => ({ ...turno })) ?? [],
        actualizadoEn: ahora, expiraEn, bloqueoHasta: null } });
      return escritura.count ? respuesta : DESCARTADA;
    } catch (error) {
      await repo.updateMany({ where: bloqueo, data: { bloqueoHasta: null } });
      throw error;
    }
  }

  async registrarEnvio(clave: ClaveConversacion, operacion: string, ahora: Date,
    { turno, limite, muestraPropuesta, intercambio, agenda }: Parameters<NonNullable<ConversacionesWhatsapp["registrarEnvio"]>>[3]) {
    const repo = this.db.conversacionWhatsapp;
    const fila = await repo.findUnique({ where: { barberiaId_canal_interlocutor: clave } });
    const estado = fila?.estado as unknown as EstadoConversacion | undefined;
    if (!fila || !estado || estado.entrega !== operacion || !fila.expiraEn || fila.expiraEn <= ahora) return;
    const turnos = Array.isArray(fila.turnos) ? fila.turnos : [];
    const { entrega: _entrega, turnos: _turnos, ...enviado } = estado;
    await repo.updateMany({
      where: { ...clave, estado: { path: ["entrega"], equals: operacion }, expiraEn: { gt: ahora } },
      data: { estado: estadoJson({ ...enviado, iniciada: true, intercambioCatalogo: intercambio ?? estado.intercambioCatalogo,
        agenda: agenda ?? estado.agenda,
        propuestaVisibleEn: muestraPropuesta ? +ahora : estado.propuestaVisibleEn }),
        turnos: limite && turno ? [...turnos, { ...turno }].slice(-limite) : turno ? [] : turnos },
    });
  }

  async reiniciarHilo(barberiaId: string, hiloId: string, actor: Actor, ahora: Date) {
    if (actor.rol !== "SUPERADMIN") throw new ErrorNoAutorizado("Solo superadmin puede reiniciar la memoria.");
    await this.db.$transaction(async (tx) => {
      const hilo = await tx.hiloWhatsapp.findFirst({ where: { id: hiloId, barberiaId } });
      if (!hilo) throw new ErrorNoEncontrado("Conversación no encontrada.");
      const { phoneNumberId, destinatario } = hilo;
      await bloquearHiloWhatsapp(tx, { barberiaId, phoneNumberId, destinatario });
      const vigente = await tx.hiloWhatsapp.findFirst({ where: { id: hiloId, barberiaId } });
      if (!vigente) throw new ErrorNoEncontrado("Conversación no encontrada.");
      if (vigente.procesandoHasta && vigente.procesandoHasta > ahora) throw new ErrorConflicto("Hay un turno en curso. Intenta de nuevo al terminar.");
      await tx.conversacionWhatsapp.deleteMany({ where: { barberiaId, canal: `meta:${phoneNumberId}`, interlocutor: destinatario } });
      await tx.registroAuditoria.create({ data: { barberiaId, administradorId: actor.administradorId, ip: actor.ip,
        accion: "ia.reiniciar-memoria", entidad: "hiloWhatsapp", entidadId: hiloId } });
    });
  }

  depurar(ahora: Date) {
    return this.db.$executeRaw`
      DELETE FROM conversaciones_whatsapp WHERE ctid IN (
        SELECT ctid FROM conversaciones_whatsapp WHERE expira_en <= ${ahora}
          AND (bloqueo_hasta IS NULL OR bloqueo_hasta <= ${ahora}) ORDER BY expira_en LIMIT 1000 FOR UPDATE SKIP LOCKED
      )`;
  }
}
