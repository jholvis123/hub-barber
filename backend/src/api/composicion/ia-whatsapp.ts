import { diaConsumoIa, InterpretarConLimites } from "../../application/bot-whatsapp/casos/interpretar-con-limites.js";
import type { Reloj } from "../../application/compartido/puertos/reloj.js";
import type { Entorno } from "../../infrastructure/configuracion/entorno.js";
import { InterpretadorDeepSeek, InterpretadorOpenAI } from "../../infrastructure/mensajeria/ia/interpretadores-http.js";
import { registroAdaptadoresIa } from "../../infrastructure/mensajeria/ia/registro-adaptadores.js";
import { IaPorBarberia } from "../../application/bot-whatsapp/casos/ia-por-barberia.js";
import { ConfiguracionIaPrisma } from "../../infrastructure/persistencia/bot-whatsapp/configuracion-ia-prisma.js";
import { CifradoTokenWhatsapp } from "../../infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";
import { ConsumoIaPrisma } from "../../infrastructure/persistencia/bot-whatsapp/consumo-ia-prisma.js";
import type { BaseDatos } from "../../infrastructure/persistencia/prisma.js";
import { ProteccionChatWhatsappPrisma } from "../../infrastructure/persistencia/bot-whatsapp/proteccion-chat-whatsapp-prisma.js";
import { MedicionChatPrisma } from "../../infrastructure/persistencia/bot-whatsapp/medicion-chat-prisma.js";
import { AJUSTES_IA } from "../../application/bot-whatsapp/puertos/configuracion-ia.js";
import type { ClaveAtencion } from "../../application/bot-whatsapp/puertos/atencion-whatsapp.js";
import type { TurnoIa } from "../../application/bot-whatsapp/puertos/consumo-ia.js";
import { MODELO_VOZ_GROQ, prepararNotaVoz, transcribirVozGroq } from "../../infrastructure/mensajeria/ia/transcribir-voz-groq.js";

export function componerIaWhatsapp(e: Entorno, db: BaseDatos, reloj: Reloj) {
  const consumo = new ConsumoIaPrisma(db);
  const proteccion = new ProteccionChatWhatsappPrisma(db);
  const medicion = new MedicionChatPrisma(db);
  const limites = { solicitudes: e.WHATSAPP_IA_SOLICITUDES_DIA, tokens: e.WHATSAPP_IA_TOKENS_DIA };
  const config = { timeoutMs: e.WHATSAPP_IA_TIMEOUT_MS, maxEntrada: e.WHATSAPP_IA_MAX_ENTRADA, maxSalida: Math.min(300, e.WHATSAPP_IA_MAX_SALIDA) };
  const baseOllama = e.WHATSAPP_IA_OLLAMA_ORIGEN;
  const configuraciones = new ConfiguracionIaPrisma(db);
  const byok = new IaPorBarberia(configuraciones, consumo, reloj,
    e.WHATSAPP_IA_CLAVE_MAESTRA ? new CifradoTokenWhatsapp(Buffer.from(e.WHATSAPP_IA_CLAVE_MAESTRA, "hex")) : null,
    registroAdaptadoresIa({ ...config, baseOllama, medirContexto: medicion.contexto }),
    e.WHATSAPP_IA_DATOS_REALES, proteccion, medicion, baseOllama);
  const deepseek = e.DEEPSEEK_API_KEY ? {
    adaptador: new InterpretadorDeepSeek({ ...config, clave: e.DEEPSEEK_API_KEY, modelo: e.WHATSAPP_IA_DEEPSEEK_MODELO }),
    tarifaEntrada: e.WHATSAPP_IA_DEEPSEEK_USD_ENTRADA_M, tarifaSalida: e.WHATSAPP_IA_DEEPSEEK_USD_SALIDA_M,
  } : undefined;
  const openai = e.OPENAI_API_KEY ? {
    adaptador: new InterpretadorOpenAI({ ...config, clave: e.OPENAI_API_KEY, modelo: e.WHATSAPP_IA_OPENAI_MODELO }),
    tarifaEntrada: e.WHATSAPP_IA_OPENAI_USD_ENTRADA_M, tarifaSalida: e.WHATSAPP_IA_OPENAI_USD_SALIDA_M,
  } : undefined;
  return {
    byok, proteccion, medicion,
    async transcribir(clave: ClaveAtencion, operacion: string, descargar: () => Promise<Buffer | undefined>, vigente: () => Promise<boolean>) {
      const secreto = process.env[`WHATSAPP_VOZ_GROQ_${clave.barberiaId.replaceAll("-", "_").toUpperCase()}`]?.trim();
      if (!e.WHATSAPP_IA_DATOS_REALES || !secreto) return null;
      const cfg = await configuraciones.leer(clave.barberiaId) ?? AJUSTES_IA;
      const turno: TurnoIa = {
        barberiaId: clave.barberiaId, dia: diaConsumoIa(reloj.ahora()), proveedor: "groq", modelo: MODELO_VOZ_GROQ,
        origen: "whatsapp", reservaTokens: 0, cliente: { clave, operacion, limite: cfg.consultasClienteDia },
      };
      if (!await vigente() || !await consumo.reservar(turno, {
        solicitudes: cfg.solicitudesDia, tokens: cfg.tokensDia, mes: { solicitudes: cfg.solicitudesMes, tokens: cfg.tokensMes },
      })) return null;
      let costoMicrousd = 0;
      let texto: string | null = null;
      try {
        const ogg = await descargar();
        const nota = ogg && await prepararNotaVoz(ogg);
        if (!nota || !await vigente()) return null;
        // Estimación según la tarifa de Whisper Turbo y el mínimo facturable de 10 segundos.
        costoMicrousd = Math.ceil(Math.max(nota.segundos, 10) * 40_000 / 3600);
        const inicio = performance.now();
        try {
          texto = await medicion.medir("proveedor", () => transcribirVozGroq(secreto, nota.wav));
          return texto;
        } finally {
          medicion.consultaIa("groq", MODELO_VOZ_GROQ, performance.now() - inicio, texto ? undefined : "voz-no-transcrita");
        }
      } finally {
        await consumo.cerrar(turno, { tokens: { entrada: 0, salida: 0 }, fallo: !texto, costoMicrousd,
          ...(texto ? {} : { error: "voz-no-transcrita" }) });
      }
    },
    async resumen(barberiaId: string) {
      const hoy = diaConsumoIa(reloj.ahora());
      const inicioMes = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), 1));
      const [dia, mes, seguridad, rendimiento, modelos] = await Promise.all([
        consumo.resumen(barberiaId, hoy, hoy), consumo.resumen(barberiaId, inicioMes, hoy), proteccion.resumen(barberiaId, inicioMes),
        medicion.resumen(barberiaId, inicioMes), consumo.porModelo(barberiaId, inicioMes, hoy),
      ]);
      return {
        dia, mes, rendimiento, modelos, seguridad: seguridad.filter(({ motivo }) => !motivo.startsWith("reglas:")),
        motivosReglas: seguridad.filter(({ motivo }) => motivo.startsWith("reglas:"))
          .map(({ motivo, total }) => ({ motivo: motivo.slice("reglas:".length), total })),
      };
    },
    interpretador: new InterpretarConLimites(e.WHATSAPP_IA_PROVEEDOR, { deepseek, openai }, consumo, limites, reloj),
    async consultar(barberiaId: string) {
      const dia = diaConsumoIa(reloj.ahora());
      return {
        dia: dia.toISOString().slice(0, 10), limites, motorPredeterminado: e.WHATSAPP_IA_PROVEEDOR,
        proveedores: {
          deepseek: { disponible: !!deepseek, modelo: e.WHATSAPP_IA_DEEPSEEK_MODELO },
          openai: { disponible: !!openai, modelo: e.WHATSAPP_IA_OPENAI_MODELO },
        },
        consumo: await consumo.consultar(barberiaId, dia),
      };
    },
  };
}
