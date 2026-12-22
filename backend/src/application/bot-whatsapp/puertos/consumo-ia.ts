import type { ProveedorConversacion, TokensInterpretacion } from "./interpretador-conversacion.js";
import type { ClaveAtencion } from "./atencion-whatsapp.js";

export type OrigenConsumoIa = "whatsapp" | "verificacion" | "simulacion" | "historico" | "voz";

export interface LimitesIa {
  solicitudes: number;
  tokens: number;
  mes?: { solicitudes: number; tokens: number };
}

export interface ConsumoDiaIa extends TokensInterpretacion {
  proveedor: ProveedorConversacion;
  solicitudes: number;
  fallos: number;
  reservados: number;
  costoEstimadoUsd: number;
}

export interface TurnoIa {
  barberiaId: string;
  dia: Date;
  proveedor: ProveedorConversacion;
  modelo?: string;
  origen?: OrigenConsumoIa;
  reservaTokens: number;
  cliente?: { clave: ClaveAtencion; operacion: string; limite: number };
}

export type RechazoCupoIa = "cuota-dia" | "cuota-mes" | "cuota-cliente" | "turno-no-vigente";
export interface ResultadoConsumoIa {
  tokens: TokensInterpretacion | null;
  fallo: boolean;
  costoMicrousd: number;
  error?: string;
  segundosAudio?: number;
}

export interface ConsumoIa {
  reservar(turno: TurnoIa, limites: LimitesIa): Promise<boolean>;
  cerrar(turno: TurnoIa, resultado: ResultadoConsumoIa): Promise<void>;
  consultar(barberiaId: string, dia: Date): Promise<ConsumoDiaIa[]>;
}
