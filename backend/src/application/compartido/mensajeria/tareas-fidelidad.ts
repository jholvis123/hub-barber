/** Tareas que publica la tarjeta de sellos y procesa el bot. */
export const TAREA_SELLO_SUMADO = "sello-sumado";

/** Avisar al cliente cuántos sellos lleva (o que su próximo servicio es gratis). */
export interface DatosTareaSelloSumado {
  barberiaId: string;
  clienteId: string;
}
