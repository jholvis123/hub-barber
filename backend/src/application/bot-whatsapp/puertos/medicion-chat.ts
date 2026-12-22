import type { ResultadoInterpretacion } from "./interpretador-conversacion.js";

export interface MedicionChat {
  trazar<T>(recepcion: number, cola: number, ejecutar: () => Promise<T>): Promise<T>;
  identificar(barberiaId: string): void;
  respuesta(motor: ResultadoInterpretacion["motor"], modelo?: string | null): void;
  medir<T>(etapa: "motor" | "proveedor" | "envio" | "agenda", operacion: () => Promise<T>): Promise<T>;
}
