import type { ErrorApi } from "@bar/shared";

/** Error de la API con el código y mensaje que envía el backend. */
export class ErrorApiCliente extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorApiCliente";
  }
}

const BASE = import.meta.env.VITE_API_URL ?? "";

/** Petición JSON a la API. Lanza ErrorApiCliente con el mensaje del backend si algo falla. */
export async function pedir<T>(ruta: string, opciones: { metodo?: "GET" | "POST"; cuerpo?: unknown } = {}): Promise<T> {
  let respuesta: Response;
  try {
    respuesta = await fetch(`${BASE}/api${ruta}`, {
      method: opciones.metodo ?? "GET",
      headers: opciones.cuerpo === undefined ? undefined : { "content-type": "application/json" },
      body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
    });
  } catch {
    throw new ErrorApiCliente(0, "SIN_CONEXION", "No pudimos conectarnos. Revisa tu internet e intenta de nuevo.");
  }

  const datos: unknown = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    const error = (datos as ErrorApi | null)?.error;
    throw new ErrorApiCliente(respuesta.status, error?.codigo ?? "ERROR", error?.mensaje ?? "Algo salió mal. Intenta de nuevo.");
  }
  return datos as T;
}
