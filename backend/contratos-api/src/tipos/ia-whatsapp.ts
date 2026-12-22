export type ProveedorIaWhatsapp = "reglas" | "gemini" | "openai" | "deepseek";
export type ModeloIaWhatsapp = "gemini-3.5-flash-lite" | "gpt-6-luna" | "deepseek-flash";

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
  entrada: number;
  salida: number;
  reservados: number;
  fallos: number;
  ultimoError: string | null;
}

export interface IaWhatsappAdmin {
  configuracion: AjustesIaWhatsapp & {
    credencial: "sin-clave" | "verificada" | "sin-verificar";
    disponible: boolean;
    datosReales: boolean;
    datosRealesDisponibles: boolean;
    pausada: boolean;
    pausaHasta: string | null;
    impedimento: string | null;
  };
  impedimentoWhatsapp: "numero-no-vinculado" | "atencion-humana" | "chatbot-desactivado" | null;
  consumo: {
    dia: ConsumoIaWhatsapp;
    mes: ConsumoIaWhatsapp;
    seguridad: { motivo: string; total: number }[];
    motivosReglas: { motivo: string; total: number }[];
    rendimiento: {
      respuestas: { motor: string; modelo: string | null; total: number }[];
      latencia: { etapa: string; muestras: number; promedio: number; p50: number; p95: number; p99: number }[];
    };
  };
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
  }[];
}
