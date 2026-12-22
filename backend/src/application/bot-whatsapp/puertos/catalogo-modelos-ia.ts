export const MODELOS_IA = {
  reglas: null, gemini: "gemini-3.5-flash-lite", openai: "gpt-6-luna", deepseek: "deepseek-flash",
  anthropic: "claude-haiku-5-5", groq: "openai/gpt-oss-20b", cloudflare: "@cf/meta/llama-3.1-8b-instruct",
  openrouter: "openai/gpt-oss-20b", ollama: "qwen3:8b",
} as const;
export type ProveedorIa = keyof typeof MODELOS_IA;
export type ProveedorConversacion = Exclude<ProveedorIa, "reglas">;

export interface ModeloIa {
  id: string;
  esquema: "estricto" | "compatible" | "solo-json";
  herramientas?: boolean;
  contexto?: number;
  salida?: number;
  tarifa?: readonly [entrada: number, salida: number];
  plan: string;
  nota?: string;
  operador?: string;
}

export const CATALOGO_IA: Record<ProveedorConversacion, { fuente: string; limites?: { texto: string; fuente: string }; modelos: readonly ModeloIa[] }> = {
  gemini: { fuente: "https://ai.google.dev/gemini-api/docs/models", modelos: [
    { id: MODELOS_IA.gemini, esquema: "compatible", herramientas: true, contexto: 1_048_576, salida: 65_536, plan: "Gratis y de pago según proyecto", nota: "Flash-Lite para alto volumen" },
    { id: "gemini-3.6-flash", esquema: "compatible", herramientas: true, contexto: 1_048_576, salida: 65_536, plan: "Según proyecto" },
  ] },
  openai: { fuente: "https://developers.openai.com/api/docs/models", modelos: [
    { id: MODELOS_IA.openai, esquema: "estricto", herramientas: true, contexto: 1_050_000, salida: 128_000, tarifa: [0.1, 0.5], plan: "Por tokens", nota: "Modelo de menor costo de esta selección" },
    { id: "gpt-6.1-terra", esquema: "estricto", herramientas: true, contexto: 1_050_000, salida: 128_000, tarifa: [1, 5], plan: "Por tokens" },
  ] },
  deepseek: { fuente: "https://api-docs.deepseek.com/quick_start/pricing", modelos: [
    { id: MODELOS_IA.deepseek, esquema: "solo-json", herramientas: true, contexto: 1_000_000, salida: 384_000, plan: "Por tokens; tarifa por franja y caché" },
    { id: "deepseek-v4-pro", esquema: "solo-json", herramientas: true, contexto: 1_000_000, salida: 384_000, plan: "Por tokens; tarifa por franja y caché" },
  ] },
  anthropic: { fuente: "https://platform.claude.com/docs/en/about-claude/models/overview", modelos: [
    { id: MODELOS_IA.anthropic, esquema: "estricto", herramientas: true, contexto: 1_000_000, salida: 128_000,
      plan: "Por tokens, desde USD 0,10 / 0,50 por millón", nota: "Familia Haiku, orientada a rapidez" },
    { id: "claude-sonnet-5-6", esquema: "estricto", herramientas: true, contexto: 1_000_000, salida: 128_000,
      tarifa: [2, 10], plan: "Por tokens", nota: "Familia Sonnet, equilibrio de capacidad y costo" },
  ] },
  groq: { fuente: "https://console.groq.com/docs/models", limites: {
    texto: "Plan gratuito publicado para estos modelos: 10 solicitudes/min, 100/día, 8.000 tokens/min y 200.000/día.",
    fuente: "https://console.groq.com/docs/rate-limits",
  }, modelos: [
    { id: MODELOS_IA.groq, esquema: "estricto", herramientas: true, contexto: 131_072, salida: 65_536, tarifa: [0.17, 0.36], plan: "Gratis con límites o Developer", nota: "Mayor rendimiento publicado de esta selección" },
    { id: "openai/gpt-oss-120b", esquema: "estricto", herramientas: true, contexto: 131_072, salida: 65_536, tarifa: [0.33, 0.71], plan: "Gratis con límites o Developer" },
    { id: "qwen/qwen3.8-27b", esquema: "estricto", herramientas: true, contexto: 131_072, salida: 16_384, tarifa: [0.8, 4], plan: "Gratis con límites o Developer", nota: "Vista previa" },
  ] },
  cloudflare: { fuente: "https://developers.cloudflare.com/workers-ai/features/json-mode/", limites: {
    texto: "Asignación gratuita publicada: 10.000 Neurons/día compartidos en Workers AI.",
    fuente: "https://developers.cloudflare.com/workers-ai/platform/pricing/",
  }, modelos: [
    { id: MODELOS_IA.cloudflare, esquema: "compatible", plan: "Cuota de Workers AI o por Neurons" },
    { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", esquema: "compatible", plan: "Cuota de Workers AI o por Neurons" },
  ] },
  openrouter: { fuente: "https://openrouter.ai/openai/gpt-oss-20b", limites: {
    texto: "Variantes :free: 20 solicitudes/min y 50/día; 1.000/día con al menos USD 10 en créditos comprados.",
    fuente: "https://openrouter.ai/docs/api/reference/limits",
  }, modelos: [
    { id: MODELOS_IA.openrouter, esquema: "estricto", herramientas: true, plan: "Por tokens", operador: "groq" },
    { id: "z-ai/glm-5.3:free", esquema: "estricto", contexto: 1_048_576,
      plan: "Gratis sujeto a límites y al operador", operador: "decart/fp4" },
  ] },
  ollama: { fuente: "https://docs.ollama.com/capabilities/structured-outputs", modelos: [
    ...["qwen3:8b", "llama3.1:8b", "mistral:7b", "gpt-oss:20b"].map((id) => ({
      id, esquema: "compatible" as const, plan: "Infraestructura propia", nota: "Requiere tener el modelo instalado",
    })),
  ] },
};

export function modeloPermitido(proveedor: ProveedorIa, id: string | null) {
  return proveedor === "reglas" ? id === null : CATALOGO_IA[proveedor].modelos.some((modelo) => modelo.id === id);
}
