/**
 * Cola de tareas en segundo plano (envíos de WhatsApp, recordatorios).
 * Si el manejador lanza un error, la tarea se reintenta más tarde.
 */
export interface OpcionesTarea {
  /** No ejecutar antes de este instante (ej. recordatorio 2 h antes de la cita). */
  ejecutarEn?: Date;
  /** Misma clave = misma tarea: encolarla de nuevo no la duplica. */
  claveUnica?: string;
}

export interface ColaTareas {
  encolar(nombre: string, datos: object, opciones?: OpcionesTarea): Promise<void>;
  procesar<T>(nombre: string, manejador: (datos: T) => Promise<void>): Promise<void>;
}
