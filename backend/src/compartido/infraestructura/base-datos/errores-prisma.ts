import { ErrorConflicto } from "../../dominio/errores/error-dominio.js";

/**
 * Si dos peticiones a la vez chocan con un índice único (P2002), lo convierte en un ErrorConflicto
 * con un mensaje entendible. `mensajes` va por nombre de columna.
 */
export async function traducirUnicos<T>(mensajes: Record<string, string>, operacion: () => Promise<T>): Promise<T> {
  try {
    return await operacion();
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      const texto = JSON.stringify((error as { meta?: unknown }).meta ?? "");
      const columna = Object.keys(mensajes).find((c) => texto.includes(c));
      throw new ErrorConflicto(columna ? mensajes[columna]! : "Ese dato ya está en uso");
    }
    throw error;
  }
}
