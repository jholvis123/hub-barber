import type { ProveedorConversacion, TokensInterpretacion } from "./interpretador-conversacion.js";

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
  reservaTokens: number;
}

export interface ConsumoIa {
  reservar(turno: TurnoIa, limites: LimitesIa): Promise<boolean>;
  cerrar(turno: TurnoIa, resultado: { tokens: TokensInterpretacion | null; fallo: boolean; costoMicrousd: number; error?: string }): Promise<void>;
  consultar(barberiaId: string, dia: Date): Promise<ConsumoDiaIa[]>;
}
