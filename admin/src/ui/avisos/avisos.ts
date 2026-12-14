import { useSyncExternalStore } from "react";

export type TipoAviso = "exito" | "error" | "info";
export interface Aviso {
  id: number;
  tipo: TipoAviso;
  texto: string;
}

let avisos: Aviso[] = [];
let siguiente = 1;
const oyentes = new Set<() => void>();
const emitir = () => oyentes.forEach((o) => o());

function quitar(id: number) {
  avisos = avisos.filter((a) => a.id !== id);
  emitir();
}

/** Muestra un mensaje breve abajo a la derecha. */
export function avisar(texto: string, tipo: TipoAviso = "exito") {
  const id = siguiente++;
  avisos = [...avisos.slice(-3), { id, tipo, texto }];
  emitir();
  setTimeout(() => quitar(id), tipo === "error" ? 6000 : 3500);
}

/** Atajo para errores: usa el mensaje que envía el backend. */
export function avisarError(error: unknown) {
  avisar(error instanceof Error ? error.message : "Algo salió mal", "error");
}

export function useAvisos() {
  return useSyncExternalStore(
    (o) => (oyentes.add(o), () => oyentes.delete(o)),
    () => avisos,
  );
}
export { quitar as cerrarAviso };
