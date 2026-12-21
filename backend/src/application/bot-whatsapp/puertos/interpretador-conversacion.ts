import type { ClaveAtencion } from "./atencion-whatsapp.js";

export const MOTORES_CONVERSACION = ["reglas", "deepseek", "openai"] as const;
export type MotorConversacion = typeof MOTORES_CONVERSACION[number];
export type ProveedorConversacion = Exclude<MotorConversacion, "reglas"> | "gemini";
export const INTENCIONES_CONVERSACION = ["hola", "servicios", "precio", "recomendar", "recomendar_reserva", "barberos", "horarios", "reservar", "mis_citas", "cancelar", "reprogramar", "web", "equipo", "continuar", "otro_barbero", "desconocida"] as const;

export interface LecturaConversacion {
  intencion: typeof INTENCIONES_CONVERSACION[number];
  /** Referencias posicionales, empezando en 1, a las opciones enviadas en este turno. */
  servicio: number | null;
  barbero: number | null;
  fecha: string | null;
  hora: string | null;
  franja?: "exacta" | "desde" | "hasta" | null;
  introduccion?: string | null;
}

export interface EntradaInterpretacion {
  mensaje: string;
  hoy: string;
  zonaHoraria: string;
  servicios: string[];
  barberos: string[];
  historial?: { rol: "cliente" | "asistente"; evento: string }[];
  opcionesRecientes?: string[];
  estilo?: { nombre: string; tono: string; personalidad: string; longitud: string; emojis: boolean; guiaDeCortesia?: string };
  contexto: {
    paso: string;
    intencion: "horarios" | "reservar" | "reprogramar" | null;
    servicio: number | null;
    barbero: number | null;
    fecha: string | null;
    hora: string | null;
  };
}

export interface ResultadoInterpretacion {
  lectura: LecturaConversacion | null;
  motor: MotorConversacion | "gemini";
  saludo?: string;
  nombreAsistente?: string;
  emojis?: boolean;
  breve?: boolean;
  fallback?: "sin-credencial" | "limite" | "sin-interpretacion" | "error-proveedor";
}

/** Propone una intención y datos candidatos; no ejecuta operaciones. */
export interface InterpretadorConversacion {
  prioritario?: boolean;
  interpretar(entrada: EntradaInterpretacion, ambito: {
    barberiaId: string; motor?: MotorConversacion; cliente?: { clave: ClaveAtencion; operacion: string };
  }): Promise<ResultadoInterpretacion>;
}

export class ErrorProveedorIa extends Error {
  constructor(readonly codigo: "credencial" | "429" | "timeout" | "no-disponible" | "respuesta-invalida" |
    "modelo-no-disponible" | "solicitud-rechazada",
    readonly esperaMs?: number) {
    super(codigo);
  }
}

export interface TokensInterpretacion {
  entrada: number;
  salida: number;
}

export type MotivoSalidaIa = "salida-truncada" | "salida-filtrada" | "respuesta-invalida";

export interface AdaptadorInterpretacion {
  preparar(entrada: EntradaInterpretacion): {
    tokensEstimados: number;
    ejecutar(): Promise<{ lectura: LecturaConversacion | null; tokens: TokensInterpretacion | null; motivoSalida?: MotivoSalidaIa }>;
  } | null;
}
