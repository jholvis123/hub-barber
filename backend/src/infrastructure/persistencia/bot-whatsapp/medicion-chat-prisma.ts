import { Prisma } from "../generado/client.js";
import type { BaseDatos } from "../prisma.js";
import type { MedicionChat } from "../../../application/bot-whatsapp/puertos/medicion-chat.js";
import { diaConsumoIa } from "../../../application/bot-whatsapp/casos/interpretar-con-limites.js";
import { medicionChatActiva, medirEtapaChat, type TurnoMedido } from "../../observabilidad/contexto-medicion-chat.js";

const rangos = [5, 10, 25, 50, 100, 200, 350, 500, 750, 1000, 1500, 2000, 3000, 5000, 8000, 15000, 30000, 60000];

export class MedicionChatPrisma implements MedicionChat {
  constructor(private readonly db: BaseDatos) {}

  identificar(id: string) {
    const contexto = medicionChatActiva.getStore();
    if (contexto) contexto.id = id;
  }

  respuesta(motor: string, modelo?: string | null) {
    const contexto = medicionChatActiva.getStore();
    if (contexto) {
      contexto.motor = motor;
      contexto.modelo = modelo;
      contexto.respuestaEn = new Date();
    }
  }

  medir = medirEtapaChat;

  contexto = (medidas: Record<string, number>) => {
    const turno = medicionChatActiva.getStore();
    for (const [parte, bytes] of Object.entries(medidas)) turno?.ms.set(`contexto:${parte}`, bytes);
  };

  consultaIa(proveedor: string, modelo: string, milisegundos?: number, error?: string) {
    const turno = medicionChatActiva.getStore();
    if (milisegundos !== undefined) turno?.ms.set(`proveedor:${proveedor}:${modelo}`, milisegundos);
    if (error) turno?.ms.set(`error-ia:${error}:${proveedor}:${modelo}`, 0);
  }

  async trazar<T>(recepcion: number, cola: number, ejecutar: () => Promise<T>) {
    const inicio = performance.now();
    const contexto: TurnoMedido = { ms: new Map([["recepcion", recepcion], ["cola", cola]]), esperas: [] };
    try { return await medicionChatActiva.run(contexto, ejecutar); }
    finally {
      if (contexto.id) {
        const duracion = performance.now() - inicio;
        let hasta = inicio;
        let espera = 0;
        for (const [desde, fin] of contexto.esperas.sort(([a], [b]) => a - b)) {
          if (fin > hasta) {
            espera += fin - Math.max(desde, hasta);
            hasta = fin;
          }
        }
        contexto.ms.set("procesamiento", Math.max(0, duracion - espera));
        contexto.ms.set("total", recepcion + cola + duracion);
        await this.guardar(contexto.id, contexto).catch(() => {}); // Telemetría auxiliar, independiente de la entrega.
      }
    }
  }

  private guardar(id: string, { ms, motor, modelo, respuestaEn }: TurnoMedido) {
    const etapaRespuesta = motor ? `respuesta:${motor}:${modelo ?? ""}` : null;
    if (etapaRespuesta) ms.set(etapaRespuesta, 0);
    const dia = diaConsumoIa(new Date());
    // Orden fijo de adquisición de filas incluso cuando distintos turnos miden distintas etapas.
    const filas = [...ms].sort(([a], [b]) => a.localeCompare(b)).map(([etapa, duracion]) => {
      const rango = rangos.find((tope) => duracion <= tope) ?? -1;
      const ultima = etapa === etapaRespuesta ? respuestaEn ?? null : null;
      return Prisma.sql`(${id}::uuid, ${dia}::date, ${etapa}, ${rango}, 1, ${Math.round(duracion)}, ${ultima}::timestamptz AT TIME ZONE 'UTC')`;
    });
    return this.db.$executeRaw`
      INSERT INTO latencia_chat_whatsapp (barberia_id, dia, etapa, rango, total, suma_ms, ultima_respuesta_en)
      VALUES ${Prisma.join(filas)}
      ON CONFLICT (barberia_id, dia, etapa, rango) DO UPDATE SET
        total = latencia_chat_whatsapp.total + EXCLUDED.total,
        suma_ms = latencia_chat_whatsapp.suma_ms + EXCLUDED.suma_ms,
        ultima_respuesta_en = GREATEST(latencia_chat_whatsapp.ultima_respuesta_en, EXCLUDED.ultima_respuesta_en)`;
  }

  async resumen(barberiaId: string, desde: Date) {
    const [filas, ultima] = await Promise.all([
      this.db.latenciaChatWhatsapp.groupBy({ by: ["etapa", "rango"],
        where: { barberiaId, dia: { gte: desde } }, _sum: { total: true, sumaMs: true } }),
      this.db.latenciaChatWhatsapp.findFirst({
        where: { barberiaId, etapa: { startsWith: "respuesta:" }, ultimaRespuestaEn: { not: null } },
        orderBy: [{ ultimaRespuestaEn: "desc" }, { etapa: "asc" }], select: { etapa: true, ultimaRespuestaEn: true },
      }),
    ]);
    const grupos = new Map<string, typeof filas>();
    for (const fila of filas) {
      const grupo = grupos.get(fila.etapa);
      if (grupo) grupo.push(fila);
      else grupos.set(fila.etapa, [fila]);
    }
    const respuestas: { motor: string; modelo: string | null; total: number }[] = [];
    const latencia = [];
    const contexto: { parte: string; muestras: number; promedioBytes: number }[] = [];
    const erroresIa: { motivo: string; proveedor: string; modelo: string; total: number }[] = [];
    for (const [etapa, datos] of grupos) {
      const muestras = datos.reduce((suma, fila) => suma + (fila._sum.total ?? 0), 0);
      if (etapa.startsWith("respuesta:")) {
        const [, motor, ...partes] = etapa.split(":");
        const modelo = partes.join(":");
        if (motor) respuestas.push({ motor, modelo: modelo || null, total: muestras });
        continue;
      }
      if (etapa.startsWith("contexto:")) {
        contexto.push({ parte: etapa.slice("contexto:".length), muestras,
          promedioBytes: datos.reduce((suma, fila) => suma + Number(fila._sum.sumaMs ?? 0), 0) / muestras });
        continue;
      }
      if (etapa.startsWith("error-ia:")) {
        const [, motivo, proveedor, ...partes] = etapa.split(":");
        if (motivo && proveedor) erroresIa.push({ motivo, proveedor, modelo: partes.join(":"), total: muestras });
        continue;
      }
      datos.sort((a, b) => (a.rango < 0 ? Infinity : a.rango) - (b.rango < 0 ? Infinity : b.rango));
      const percentil = (p: number) => {
        let acumulado = 0;
        for (const dato of datos) {
          acumulado += dato._sum.total ?? 0;
          if (acumulado >= Math.ceil(muestras * p)) return dato.rango;
        }
        return -1;
      };
      latencia.push({ etapa, muestras, promedio: Math.round(datos.reduce((suma, fila) => suma + Number(fila._sum.sumaMs ?? 0), 0) / muestras),
        p50: percentil(0.5), p95: percentil(0.95), p99: percentil(0.99) });
    }
    const [, motor, ...modelo] = ultima?.etapa.split(":") ?? [];
    const ultimaRespuesta = motor && ultima?.ultimaRespuestaEn
      ? { motor, modelo: modelo.join(":") || null, en: ultima.ultimaRespuestaEn.toISOString() } : null;
    return { latencia, respuestas, contexto, erroresIa, ultimaRespuesta };
  }
}
