import type { ResultadoInterpretacion } from "./interpretador-conversacion.js";

export type EtapaMedidaChat = "motor" | "proveedor" | "envio" | "agenda" | "voz-descarga" | "voz-decodificacion";

export interface MedicionChat {
  trazar<T>(recepcion: number, cola: number, ejecutar: () => Promise<T>): Promise<T>;
  identificar(barberiaId: string): void;
  respuesta(motor: ResultadoInterpretacion["motor"], modelo?: string | null): void;
  medir<T>(etapa: EtapaMedidaChat, operacion: () => Promise<T>): Promise<T>;
  consultaIa?(proveedor: string, modelo: string, milisegundos?: number, error?: string): void;
}
