import { diaConsumoIa, InterpretarConLimites } from "../../application/bot-whatsapp/casos/interpretar-con-limites.js";
import type { Reloj } from "../../application/compartido/puertos/reloj.js";
import type { Entorno } from "../../infrastructure/configuracion/entorno.js";
import { InterpretadorDeepSeek, InterpretadorOpenAI } from "../../infrastructure/mensajeria/ia/interpretadores-http.js";
import { ConsumoIaPrisma } from "../../infrastructure/persistencia/bot-whatsapp/consumo-ia-prisma.js";
import type { BaseDatos } from "../../infrastructure/persistencia/prisma.js";

export function componerIaWhatsapp(e: Entorno, db: BaseDatos, reloj: Reloj) {
  const consumo = new ConsumoIaPrisma(db);
  const limites = { solicitudes: e.WHATSAPP_IA_SOLICITUDES_DIA, tokens: e.WHATSAPP_IA_TOKENS_DIA };
  const config = { timeoutMs: e.WHATSAPP_IA_TIMEOUT_MS, maxEntrada: e.WHATSAPP_IA_MAX_ENTRADA, maxSalida: e.WHATSAPP_IA_MAX_SALIDA };
  const deepseek = e.DEEPSEEK_API_KEY ? {
    adaptador: new InterpretadorDeepSeek({ ...config, clave: e.DEEPSEEK_API_KEY, modelo: e.WHATSAPP_IA_DEEPSEEK_MODELO }),
    tarifaEntrada: e.WHATSAPP_IA_DEEPSEEK_USD_ENTRADA_M, tarifaSalida: e.WHATSAPP_IA_DEEPSEEK_USD_SALIDA_M,
  } : undefined;
  const openai = e.OPENAI_API_KEY ? {
    adaptador: new InterpretadorOpenAI({ ...config, clave: e.OPENAI_API_KEY, modelo: e.WHATSAPP_IA_OPENAI_MODELO }),
    tarifaEntrada: e.WHATSAPP_IA_OPENAI_USD_ENTRADA_M, tarifaSalida: e.WHATSAPP_IA_OPENAI_USD_SALIDA_M,
  } : undefined;
  return {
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
