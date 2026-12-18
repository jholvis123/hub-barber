import { ErrorConflicto } from "../../domain/compartido/error-dominio.js";

/** Convierte un choque de índice único (P2002) en ErrorConflicto. */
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
