import { AsyncLocalStorage } from "node:async_hooks";

export interface TurnoMedido {
  id?: string;
  motor?: string;
  modelo?: string | null;
  ms: Map<string, number>;
  esperas: [inicio: number, fin: number][];
}

export const medicionChatActiva = new AsyncLocalStorage<TurnoMedido>();

export async function medirEtapaChat<T>(etapa: "motor" | "proveedor" | "envio" | "postgres", operacion: () => Promise<T>) {
  const contexto = medicionChatActiva.getStore();
  if (!contexto) return operacion();
  const inicio = performance.now();
  try { return await operacion(); }
  finally {
    const fin = performance.now();
    contexto.ms.set(etapa, (contexto.ms.get(etapa) ?? 0) + fin - inicio);
    if (etapa !== "motor") contexto.esperas.push([inicio, fin]);
  }
}
