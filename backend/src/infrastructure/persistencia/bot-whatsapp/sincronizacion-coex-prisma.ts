import type { AmbitoSync, EstadoSincronizacion, EventoCoex, RepositorioSincronizacion, TipoSincronizacion } from "../../../application/bot-whatsapp/puertos/sincronizacion-coex.js";
import type { Prisma } from "../generado/client.js";
import type { BaseDatos } from "../prisma.js";

const denegada: EstadoSincronizacion = { contactos: "no-autorizada", historial: "no-autorizada" };

async function bloquear(tx: Prisma.TransactionClient, barberiaId: string) {
  const llave = `conexion-whatsapp:barberia:${barberiaId}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`;
}

export class SincronizacionCoexPrisma implements RepositorioSincronizacion {
  constructor(private readonly db: BaseDatos) {}

  reclamar(barberiaId: string, tipo: TipoSincronizacion, ahora: Date): Promise<AmbitoSync | null> {
    return this.db.$transaction(async (tx) => {
      await bloquear(tx, barberiaId);
      const fila = await tx.conexionWhatsapp.findUnique({ where: { barberiaId } });
      if (!fila?.coexistencia || fila.revocadaEn || fila.suspendidaMetaEn || !fila.wabaId || !fila.phoneNumberId ||
          !fila.coexistenciaAceptadaEn || ahora.getTime() - fila.coexistenciaAceptadaEn.getTime() >= 86_400_000) return null;
      const estado = (fila.sincronizacionCoex ?? denegada) as EstadoSincronizacion;
      if (estado[tipo] !== "pendiente") return null;
      await tx.conexionWhatsapp.update({ where: { id: fila.id }, data: { sincronizacionCoex: { ...estado, [tipo]: "solicitada" } } });
      return { barberiaId, wabaId: fila.wabaId, phoneNumberId: fila.phoneNumberId };
    });
  }

  async resultado(ambito: AmbitoSync, tipo: TipoSincronizacion, solicitud: string | null) {
    await this.db.$transaction(async (tx) => {
      await bloquear(tx, ambito.barberiaId);
      const fila = await tx.conexionWhatsapp.findFirst({ where: { ...ambito, coexistencia: true, revocadaEn: null } });
      if (!fila) return;
      const estados = (fila.sincronizacionCoex ?? denegada) as EstadoSincronizacion;
      if (estados[tipo] === "no-autorizada") return;
      const referencia = (fila.solicitudesSyncCoex ?? {}) as Record<string, string>;
      if (solicitud || estados[tipo] === "solicitada") {
        await tx.conexionWhatsapp.update({ where: { id: fila.id }, data: solicitud
          ? { solicitudesSyncCoex: { ...referencia, [tipo]: solicitud } }
          : { sincronizacionCoex: { ...estados, [tipo]: "sin-confirmar" } } });
      }
    });
  }

  async retirar(barberiaId: string) {
    await this.db.$transaction(async (tx) => {
      await bloquear(tx, barberiaId);
      await tx.conexionWhatsapp.updateMany({ where: { barberiaId, coexistencia: true }, data: { sincronizacionCoex: denegada } });
    });
  }

  async rechazarHistorial(phoneNumberId: string) {
    // El formato sin entry identifica únicamente el número. Nunca transporta mensajes.
    const fila = await this.db.conexionWhatsapp.findUnique({ where: { phoneNumberId } });
    if (!fila?.coexistencia || !fila.wabaId || fila.revocadaEn) return;
    await this.recibir({ phoneNumberId, wabaId: fila.wabaId, historial: { mensajes: [], estado: "rechazada" } });
  }

  async recibir(evento: EventoCoex) {
    const { wabaId, phoneNumberId } = evento;
    const candidata = await this.db.conexionWhatsapp.findFirst({
      where: { wabaId, phoneNumberId, coexistencia: true, revocadaEn: null }, select: { barberiaId: true },
    });
    if (!candidata) return;
    const { barberiaId } = candidata;
    await this.db.$transaction(async (tx) => {
      await bloquear(tx, barberiaId);
      const fila = await tx.conexionWhatsapp.findFirst({ where: { barberiaId, wabaId, phoneNumberId, coexistencia: true, revocadaEn: null } });
      if (!fila) return;
      const estados = (fila.sincronizacionCoex ?? denegada) as EstadoSincronizacion;
      const autorizada = (tipo: TipoSincronizacion) => ["solicitada", "recibiendo", "completada", "sin-confirmar"].includes(estados[tipo]);
      if (evento.historial && autorizada("historial")) {
        const todos = evento.historial.mensajes.filter((m) => fila.coexistenciaAceptadaEn && m.fecha < fila.coexistenciaAceptadaEn);
        for (let i = 0; i < todos.length; i += 250) await tx.mensajeWhatsapp.createMany({ skipDuplicates: true, data:
          todos.slice(i, i + 250).map((m) => ({
            barberiaId, phoneNumberId, waMessageId: m.id, telefono: m.cliente,
            direccion: m.entrante ? "ENTRANTE" : "SALIENTE", eventoEn: m.fecha, creadoEn: m.fecha,
            tipo: "texto", origenAtencion: "historial", contenido: { texto: m.texto },
          })) });
        const clientes = new Map<string, Date>();
        for (const m of todos) if (!clientes.has(m.cliente) || clientes.get(m.cliente)! < m.fecha) clientes.set(m.cliente, m.fecha);
        if (clientes.size) await tx.hiloWhatsapp.createMany({ skipDuplicates: true, data: [...clientes].map(([destinatario, actividadEn]) =>
          ({ barberiaId, phoneNumberId, destinatario, actividadEn })) });
        estados.historial = estados.historial === "completada" && evento.historial.estado !== "rechazada" ? "completada" : evento.historial.estado;
      }
      if (evento.contactos?.length && autorizada("contactos")) {
        const cambios = JSON.stringify(evento.contactos);
        await tx.$executeRaw`INSERT INTO contactos_coexistencia
          (barberia_id, phone_number_id, identidad, nombre, eliminado, cambio_en)
          SELECT DISTINCT ON (identidad) ${barberiaId}::uuid, ${phoneNumberId}, identidad, nombre, eliminado, fecha
          FROM jsonb_to_recordset(${cambios}::jsonb) AS c(identidad text, nombre text, eliminado boolean, fecha timestamp)
          ORDER BY identidad, fecha DESC
          ON CONFLICT (barberia_id, phone_number_id, identidad)
          DO UPDATE SET nombre = EXCLUDED.nombre, eliminado = EXCLUDED.eliminado, cambio_en = EXCLUDED.cambio_en
          WHERE contactos_coexistencia.cambio_en < EXCLUDED.cambio_en`;
        estados.contactos = "recibiendo";
      }
      await tx.conexionWhatsapp.update({ where: { id: fila.id }, data: { sincronizacionCoex: estados } });
    }, { timeout: 20_000 });
  }
}
