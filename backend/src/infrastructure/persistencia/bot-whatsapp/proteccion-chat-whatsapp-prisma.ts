import { randomUUID } from "node:crypto";
import { diaConsumoIa } from "../../../application/bot-whatsapp/casos/interpretar-con-limites.js";
import type { ClaveAtencion } from "../../../application/bot-whatsapp/puertos/atencion-whatsapp.js";
import { LIMITES_SEGURIDAD_CHAT } from "../../../application/bot-whatsapp/puertos/configuracion-ia.js";
import { EDAD_MAX_EVENTO_CHAT_MS, type AdmisionChat, type ProteccionChatWhatsapp } from "../../../application/bot-whatsapp/puertos/proteccion-chat-whatsapp.js";
import type { BaseDatos } from "../prisma.js";
import { bloquearHiloWhatsapp } from "./bandeja-whatsapp-prisma.js";

const VENTANA = 60_000;
const VIGENCIA_TURNO = 90_000;
const UMBRAL_ABUSO = 3;

export async function contarBloqueo(db: Pick<BaseDatos, "seguridadIaWhatsapp">, barberiaId: string, motivo: Parameters<ProteccionChatWhatsapp["registrar"]>[1], dia: Date) {
  await db.seguridadIaWhatsapp.upsert({
    where: { barberiaId_dia_motivo: { barberiaId, dia, motivo } },
    create: { barberiaId, dia, motivo, total: 1 }, update: { total: { increment: 1 } },
  });
}

export class ProteccionChatWhatsappPrisma implements ProteccionChatWhatsapp {
  constructor(private readonly db: BaseDatos) {}

  admitir(clave: ClaveAtencion, longitud: number, ahora: Date, eventoEn?: Date): Promise<AdmisionChat> {
    return this.db.$transaction(async (tx) => {
      await bloquearHiloWhatsapp(tx, clave);
      const hilo = await tx.hiloWhatsapp.upsert({
        where: { barberiaId_phoneNumberId_destinatario: clave }, create: { ...clave, actividadEn: ahora }, update: {},
      });
      if (eventoEn && (+ahora - +eventoEn >= EDAD_MAX_EVENTO_CHAT_MS || (hilo.ultimoEventoBotEn && eventoEn < hilo.ultimoEventoBotEn))) {
        await contarBloqueo(tx, clave.barberiaId, "evento-atrasado", diaConsumoIa(ahora));
        return { motivo: "evento-atrasado", avisar: false };
      }
      const config = await tx.configuracionIaWhatsapp.findUnique({ where: { barberiaId: clave.barberiaId },
        select: { mensajesMinuto: true, maxCaracteres: true, memoriaMensajes: true, memoriaHoras: true, pausaAbusoMinutos: true } });
      const limites = config ?? LIMITES_SEGURIDAD_CHAT;
      const desde = +ahora - VENTANA;
      const recientes = hilo.turnosRecientes.filter((t) => +t > desde);
      const activo = !!hilo.procesandoHasta && hilo.procesandoHasta > ahora;
      const motivo = hilo.pausaAbusoHasta && hilo.pausaAbusoHasta > ahora ? "pausa"
        : longitud > limites.maxCaracteres ? "longitud"
        : recientes.length >= limites.mensajesMinuto ? "frecuencia"
        : activo ? "concurrencia" : null;
      if (motivo) {
        const esPausa = motivo === "pausa";
        const incidentes = [...hilo.incidentesRecientes.filter((t) => +t > desde), ahora].slice(-UMBRAL_ABUSO);
        const escalar = !esPausa && incidentes.length >= UMBRAL_ABUSO;
        const avisar = !esPausa && !activo && (!hilo.avisoLimiteEn || +hilo.avisoLimiteEn <= desde);
        if (!esPausa) await tx.hiloWhatsapp.update({ where: { id: hilo.id }, data: {
          actividadEn: ahora > hilo.actividadEn ? ahora : hilo.actividadEn,
          incidentesRecientes: escalar ? [] : incidentes, avisoLimiteEn: avisar ? ahora : undefined,
          pausaAbusoHasta: escalar ? new Date(+ahora + limites.pausaAbusoMinutos * VENTANA) : undefined,
        } });
        const dia = diaConsumoIa(ahora);
        await contarBloqueo(tx, clave.barberiaId, motivo, dia);
        if (escalar) await contarBloqueo(tx, clave.barberiaId, "abuso", dia);
        return { avisar, motivo };
      }
      const operacion = randomUUID();
      await tx.hiloWhatsapp.update({ where: { id: hilo.id }, data: {
        turnosRecientes: [...recientes, ahora], pausaAbusoHasta: null, operacionBot: operacion, procesandoHasta: new Date(+ahora + VIGENCIA_TURNO),
        ultimoEventoBotEn: eventoEn,
      } });
      return { operacion, memoriaMensajes: limites.memoriaMensajes, memoriaHoras: limites.memoriaHoras };
    });
  }

  async liberar(clave: ClaveAtencion, operacion: string) {
    await this.db.hiloWhatsapp.updateMany({ where: { ...clave, operacionBot: operacion }, data: { operacionBot: null, procesandoHasta: null } });
  }

  async vigente(clave: ClaveAtencion, operacion: string, ahora: Date, revision?: number) {
    const hilo = await this.db.hiloWhatsapp.findFirst({ where: { ...clave, operacionBot: operacion, procesandoHasta: { gt: ahora }, revision,
      humana: false, AND: [
        { OR: [{ pausaAbusoHasta: null }, { pausaAbusoHasta: { lte: ahora } }] },
        { OR: [{ pausaHasta: null }, { pausaHasta: { lte: ahora } }] },
      ] }, select: { id: true } });
    return !!hilo;
  }

  async avisarCupo(clave: ClaveAtencion, operacion: string, ahora: Date) {
    const cambio = await this.db.hiloWhatsapp.updateMany({
      where: { ...clave, operacionBot: operacion, OR: [{ avisoLimiteEn: null }, { avisoLimiteEn: { lte: new Date(+ahora - VENTANA) } }] },
      data: { avisoLimiteEn: ahora },
    });
    return cambio.count === 1;
  }

  registrar(barberiaId: string, motivo: Parameters<ProteccionChatWhatsapp["registrar"]>[1], ahora: Date) {
    return contarBloqueo(this.db, barberiaId, motivo, diaConsumoIa(ahora));
  }

  async resumen(barberiaId: string, desde: Date) {
    const filas = await this.db.seguridadIaWhatsapp.groupBy({ by: ["motivo"], where: { barberiaId, dia: { gte: desde } },
      _sum: { total: true } });
    return filas.map(({ motivo, _sum }) => ({ motivo, total: _sum.total ?? 0 }));
  }
}
