import type { ClaveAtencion } from "./atencion-whatsapp.js";
import type { ProveedorConversacion } from "./catalogo-modelos-ia.js";
export type { ProveedorConversacion } from "./catalogo-modelos-ia.js";

export const MOTORES_CONVERSACION = ["reglas", "deepseek", "openai"] as const;
export type MotorConversacion = typeof MOTORES_CONVERSACION[number];
export const INTENCIONES_CONVERSACION = ["hola", "servicios", "alternativas", "precio", "mas_barato", "comparar", "consultar_servicio",
  "recomendar", "recomendar_reserva", "barberos", "horarios", "reservar", "mis_citas", "cancelar", "reprogramar", "web", "equipo", "continuar", "otro_barbero", "tema", "desconocida"] as const;

export type IntencionCatalogo = Extract<LecturaConversacion["intencion"], "servicios" | "alternativas" | "precio" | "mas_barato" |
  "comparar" | "consultar_servicio" | "recomendar" | "recomendar_reserva">;

export type HechoCatalogo = "catalogo" | "alternativas" | "unico" | "unico_conocido" | "sin_mas" | "precio" | "menor_precio" | "sin_menor_precio" |
  "comparacion" | "falta_comparacion" | "falta_referencia" | "servicio_no_encontrado" | "aclarar_estilo" | "sugerencia" | "fuera_presupuesto" | "sin_catalogo";
export const PREFERENCIAS_ESTILO = ["clasico", "moderno", "facil_mantener", "cambio"] as const;
export type PreferenciaEstiloChat = typeof PREFERENCIAS_ESTILO[number];
export const ALCANCES_AGENDA = ["dia", "proximos", "alternativas", "primero", "semana", "semana_siguiente", "fin_de_semana", "rango"] as const;
export const ALCANCES_EQUIPO = ["solo", "preferido", "cualquiera"] as const;
export type AlcanceAgenda = typeof ALCANCES_AGENDA[number];
export type AlcanceEquipo = typeof ALCANCES_EQUIPO[number];
export const CONSULTAS_ADICIONALES = ["precio", "servicios", "barberos"] as const;

export interface LecturaConversacion {
  intencion: typeof INTENCIONES_CONVERSACION[number];
  /** Referencias posicionales, empezando en 1, a las opciones enviadas en este turno. */
  servicio: number | null;
  barbero: number | null;
  fecha: string | null;
  hora: string | null;
  franja?: "exacta" | "desde" | "hasta" | null;
  introduccion?: string | null;
  compararCon?: number | null;
  presupuesto?: number | null;
  /** Redacción candidata; los datos de negocio se representan por {{dato}}. */
  respuesta?: string | null;
  preferenciaEstilo?: PreferenciaEstiloChat | null;
  agenda?: AlcanceAgenda | null;
  equipo?: AlcanceEquipo | null;
  hasta?: string | null;
  servicioEconomico?: boolean | null;
  horaCualquiera?: boolean | null;
  fechaEstricta?: boolean | null;
  opcionAgenda?: number | null;
  consultaAdicional?: typeof CONSULTAS_ADICIONALES[number] | null;
  /** Con intencion «tema»: índice (desde 1) en `temas` de la entrada. */
  tema?: number | null;
}

export interface EntradaInterpretacion {
  mensaje: string;
  hoy: string;
  zonaHoraria: string;
  servicios: string[];
  barberos: string[];
  precios?: (number | null)[];
  moneda?: string;
  totalServicios?: number;
  intercambioCatalogo?: { pregunta: IntencionCatalogo; respuesta: HechoCatalogo; mostrados: number[]; referencia: number | null; presupuestoCentavos?: number };
  historial?: { rol: "cliente" | "asistente"; evento: string }[];
  recuerdosNoConfiables?: { cliente: string; asistente: string; intencion?: string }[];
  iniciada?: boolean;
  preferenciaEstilo?: PreferenciaEstiloChat;
  opcionesRecientes?: string[];
  opcionesAgenda?: string[];
  contextoAgenda?: { alcance: AlcanceAgenda; equipo: AlcanceEquipo; fecha?: string; hasta?: string; hora?: string; servicio: number | null; barbero: number | null };
  /** Lo que el local responde fuera de la agenda (horario, ubicación, pagos, preguntas propias…). */
  temas?: string[];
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
  motor: ProveedorConversacion | "reglas";
  modelo?: string;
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
    "modelo-no-disponible" | "solicitud-rechazada" | "saldo-insuficiente" | "cuota-agotada" | "contexto",
    readonly esperaMs?: number) {
    super(codigo);
  }
}

export interface TokensInterpretacion {
  entrada: number;
  salida: number;
}

export type MotivoSalidaIa = "salida-truncada" | "salida-filtrada" | "respuesta-invalida";

export interface LecturaProveedorIa {
  lectura: LecturaConversacion | null;
  tokens: TokensInterpretacion | null;
  motivoSalida?: MotivoSalidaIa;
}

/** Un texto corto que redacta la IA (sin JSON). Los datos van aparte de la instrucción y se tratan como no confiables. */
export interface PedidoRedaccion {
  instruccion: string;
  datos: object;
}

export interface RedaccionProveedorIa {
  texto: string | null;
  tokens: TokensInterpretacion | null;
  motivoSalida?: MotivoSalidaIa;
}

export interface AdaptadorInterpretacion {
  listarModelos?(): Promise<string[]>;
  /** Redacción libre y breve (ej. la invitación a seguir las redes). */
  redactar?(pedido: PedidoRedaccion): {
    tokensEstimados: number;
    ejecutar(): Promise<RedaccionProveedorIa>;
  } | null;
  preparar(entrada: EntradaInterpretacion): {
    tokensEstimados: number;
    ejecutar(): Promise<LecturaProveedorIa>;
  } | null;
}
