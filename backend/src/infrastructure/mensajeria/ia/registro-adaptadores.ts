import { CATALOGO_IA, type ProveedorConversacion } from "../../../application/bot-whatsapp/puertos/catalogo-modelos-ia.js";
import type { AdaptadorInterpretacion } from "../../../application/bot-whatsapp/puertos/interpretador-conversacion.js";
import { InterpretadorAnthropic, InterpretadorCloudflare, InterpretadorDeepSeek, InterpretadorGemini, InterpretadorGroq,
  InterpretadorOllama, InterpretadorOpenAI, InterpretadorOpenRouter, type ConfigAdaptadorIa } from "./interpretadores-http.js";

const adaptadores = {
  deepseek: InterpretadorDeepSeek, openai: InterpretadorOpenAI, gemini: InterpretadorGemini,
  anthropic: InterpretadorAnthropic, groq: InterpretadorGroq, cloudflare: InterpretadorCloudflare,
  openrouter: InterpretadorOpenRouter, ollama: InterpretadorOllama,
};

export function registroAdaptadoresIa(config: Omit<ConfigAdaptadorIa, "clave" | "modelo">) {
  return (proveedor: ProveedorConversacion, clave: string, salidaMaxima: number, modelo: string, cuentaId: string | null): AdaptadorInterpretacion => {
    const ficha = CATALOGO_IA[proveedor].modelos.find((m) => m.id === modelo);
    if (!ficha) throw new Error("Modelo fuera del catálogo administrado.");
    const maxSalida = Math.min(config.maxSalida, salidaMaxima, ficha.salida ?? Infinity);
    const maxEntrada = Math.min(config.maxEntrada, (proveedor === "ollama" ? 8192 : ficha.contexto ?? Infinity) - maxSalida);
    return new adaptadores[proveedor]({ ...config, clave, modelo, cuentaId, maxSalida, maxEntrada,
      operador: ficha.operador, esquemaEstricto: ficha.esquema === "estricto" });
  };
}
