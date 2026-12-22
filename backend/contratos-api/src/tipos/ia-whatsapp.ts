import type { VistaMensajeWhatsappAdmin } from "./whatsapp.js";

export type ProveedorIaWhatsapp = "reglas" | "gemini" | "openai" | "deepseek" | "anthropic" | "groq" | "cloudflare" | "openrouter" | "ollama";
export type ModeloIaWhatsapp = string;
export type EstadoCredencialIa = "sin-clave" | "verificada" | "sin-verificar";
export type OrigenConsumoIa = "whatsapp" | "verificacion" | "simulacion" | "historico" | "voz";

export interface ProveedorCatalogoIa {
  proveedor: Exclude<ProveedorIaWhatsapp, "reglas">;
  disponible: boolean;
  modelo: string;
  credencial: EstadoCredencialIa;
  datosReales: boolean;
  ultimoError: string | null;
  fuente: string;
  limites?: { texto: string; fuente: string };
  modelos: {
    id: string; esquema: "estricto" | "compatible" | "solo-json"; herramientas?: boolean; contexto?: number; salida?: number;
    tarifa?: readonly [number, number]; plan: string; nota?: string; operador?: string;
  }[];
}

export interface AjustesIaWhatsapp {
  version: number;
  activa: boolean;
  proveedor: ProveedorIaWhatsapp;
  modelo: ModeloIaWhatsapp | null;
  nombre: string;
  tono: "cercano" | "formal" | "casual";
  saludo: string;
  personalidad: string;
  promptPersonalizado: string;
  longitud: "breve" | "normal";
  emojis: boolean;
  solicitudesDia: number;
  solicitudesMes: number;
  tokensDia: number;
  tokensMes: number;
  modeloVoz?: string;
  audiosDia?: number;
  audiosMes?: number;
  mensajesMinuto: number;
  consultasClienteDia: number;
  maxCaracteres: number;
  salidaMaxima: number;
  memoriaMensajes: number;
  memoriaHoras: number;
  pausaAbusoMinutos: number;
}

export interface ConsumoIaWhatsapp {
  solicitudes: number;
  exitos: number;
  entrada: number;
  salida: number;
  reservados: number;
  fallos: number;
  ultimoError: string | null;
  segundosAudio?: number;
}

export interface IaWhatsappAdmin {
  configuracion: AjustesIaWhatsapp & {
    credencial: EstadoCredencialIa;
    proveedores: ProveedorCatalogoIa[];
    disponible: boolean;
    datosReales: boolean;
    datosRealesDisponibles: boolean;
    vozAutorizada?: boolean;
    pausada: boolean;
    pausaHasta: string | null;
    impedimento: string | null;
    ultimoError: string | null;
    limitesEstilo: { personalidad: number; promptPersonalizado: number };
  };
  impedimentoWhatsapp: "numero-no-vinculado" | "atencion-humana" | "chatbot-desactivado" | null;
  vozHabilitada?: boolean;
  consumo: {
    dia: ConsumoIaWhatsapp;
    mes: ConsumoIaWhatsapp;
    voz?: { dia: ConsumoIaWhatsapp; mes: ConsumoIaWhatsapp };
    seguridad: { motivo: string; total: number }[];
    motivosReglas: { motivo: string; total: number }[];
    modelos: (Omit<ConsumoIaWhatsapp, "ultimoError"> & { proveedor: string; modelo: string | null; origen: OrigenConsumoIa; costoEstimadoUsd: number })[];
    rendimiento: {
      respuestas: { motor: string; modelo: string | null; total: number }[];
      latencia: { etapa: string; muestras: number; promedio: number; p50: number; p95: number; p99: number }[];
      contexto: { parte: string; muestras: number; promedioBytes: number }[];
      erroresIa: { motivo: string; proveedor: string; modelo: string; total: number }[];
      ultimaRespuesta: { motor: string; modelo: string | null; en: string } | null;
    };
  };
}

export interface ResultadoComparacionIa {
  proveedor: Exclude<ProveedorIaWhatsapp, "reglas">;
  modelo: string | null;
  respuesta?: string;
  motor?: ProveedorIaWhatsapp;
  intencion?: string | null;
  operacion?: string | null;
  tokens?: { entrada: number; salida: number } | null;
  ms?: number;
  proveedorMs?: number;
  validacion?: "valida" | "sin-lectura" | "reglas-locales";
  error?: string;
  detalle?: string;
}

export interface SimulacionIaWhatsapp {
  turnos: {
    mensaje: string;
    respuesta: string;
    motor: ProveedorIaWhatsapp;
    fallback?: string;
    paso: string;
    cita: string | null;
    ms?: number;
    redaccionIa?: boolean;
    vista?: VistaMensajeWhatsappAdmin;
  }[];
}
