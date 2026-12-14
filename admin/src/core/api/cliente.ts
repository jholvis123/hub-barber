import type { ErrorApi } from "@bar/shared";

/** Error de la API con el código y mensaje del backend. */
export class ErrorApiPanel extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorApiPanel";
  }
}

type Metodo = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** Se avisa cuando la sesión venció, para mandar al usuario a la pantalla de entrada. */
let alPerderSesion: (() => void) | null = null;
export function escucharPerdidaSesion(funcion: () => void) {
  alPerderSesion = funcion;
}

/**
 * Petición al panel (/api/admin...). Siempre:
 *  - con la cookie de sesión (credentials: "include"),
 *  - con la cabecera X-Panel que el backend exige para cambiar datos (protección CSRF).
 */
export async function pedirAdmin<T>(ruta: string, opciones: { metodo?: Metodo; cuerpo?: unknown; formulario?: FormData } = {}): Promise<T> {
  const esJson = opciones.cuerpo !== undefined;
  let respuesta: Response;
  try {
    respuesta = await fetch(`/api/admin${ruta}`, {
      method: opciones.metodo ?? "GET",
      credentials: "include",
      headers: { "x-panel": "1", ...(esJson ? { "content-type": "application/json" } : {}) },
      body: esJson ? JSON.stringify(opciones.cuerpo) : opciones.formulario,
    });
  } catch {
    throw new ErrorApiPanel(0, "SIN_CONEXION", "No hay conexión con el servidor.");
  }

  if (respuesta.status === 204) return undefined as T;
  const datos: unknown = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    const error = (datos as ErrorApi | null)?.error;
    if (respuesta.status === 401 && ruta !== "/sesion") alPerderSesion?.();
    throw new ErrorApiPanel(respuesta.status, error?.codigo ?? "ERROR", error?.mensaje ?? "Algo salió mal. Intenta de nuevo.");
  }
  return datos as T;
}
