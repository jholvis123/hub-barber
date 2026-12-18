/** Tareas que publica la caja y procesa el bot. */
export const TAREA_CIERRE_CAJA = "caja-cerrada";

/** Avisar al dueño con el resumen de la caja que se cerró. */
export interface DatosTareaCierreCaja {
  barberiaId: string;
  cajaId: string;
}
