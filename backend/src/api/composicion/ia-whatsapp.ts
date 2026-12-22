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

export function componerIaWhatsapp(e: Entorno, db: BaseDatos, reloj: Reloj) {
  const consumo = new ConsumoIaPrisma(db);
  const proteccion = new ProteccionChatWhatsappPrisma(db);
  const medicion = new MedicionChatPrisma(db);
  const limites = { solicitudes: e.WHATSAPP_IA_SOLICITUDES_DIA, tokens: e.WHATSAPP_IA_TOKENS_DIA };
  const config = { timeoutMs: e.WHATSAPP_IA_TIMEOUT_MS, maxEntrada: e.WHATSAPP_IA_MAX_ENTRADA, maxSalida: Math.min(300, e.WHATSAPP_IA_MAX_SALIDA) };
  const baseOllama = e.WHATSAPP_IA_OLLAMA_ORIGEN;
  const byok = new IaPorBarberia(new ConfiguracionIaPrisma(db), consumo, reloj,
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
