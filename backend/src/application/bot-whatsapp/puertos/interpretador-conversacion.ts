export const MOTORES_CONVERSACION = ["reglas", "deepseek", "openai"] as const;
export type MotorConversacion = typeof MOTORES_CONVERSACION[number];
export type ProveedorConversacion = Exclude<MotorConversacion, "reglas">;
export const INTENCIONES_CONVERSACION = ["servicios", "barberos", "horarios", "reservar", "cancelar", "web", "equipo", "continuar", "desconocida"] as const;

export interface LecturaConversacion {
  intencion: typeof INTENCIONES_CONVERSACION[number];
  /** Referencias posicionales, empezando en 1, a las opciones enviadas en este turno. */
  servicio: number | null;
  barbero: number | null;
  fecha: string | null;
  hora: string | null;
}

export interface EntradaInterpretacion {
  mensaje: string;
  hoy: string;
  zonaHoraria: string;
  servicios: string[];
  barberos: string[];
  contexto: {
    paso: string;
    intencion: "horarios" | "reservar" | null;
    servicio: number | null;
    barbero: number | null;
    fecha: string | null;
    hora: string | null;
  };
}

export interface ResultadoInterpretacion {
  lectura: LecturaConversacion | null;
  motor: MotorConversacion;
  fallback?: "sin-credencial" | "limite" | "sin-interpretacion" | "error-proveedor";
}

/** Propone una intención y datos candidatos; no ejecuta operaciones. */
export interface InterpretadorConversacion {
  interpretar(entrada: EntradaInterpretacion, ambito: { barberiaId: string; motor?: MotorConversacion }): Promise<ResultadoInterpretacion>;
}

export interface TokensInterpretacion {
  entrada: number;
  salida: number;
}

export interface AdaptadorInterpretacion {
  preparar(entrada: EntradaInterpretacion): {
    tokensEstimados: number;
    ejecutar(): Promise<{ lectura: LecturaConversacion | null; tokens: TokensInterpretacion | null }>;
  } | null;
}
