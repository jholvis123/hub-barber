/** Extensión futura: propone una intención para el menú; no ejecuta operaciones. */
export interface InterpretadorConversacion {
  interpretar(texto: string): Promise<"servicios" | "barberos" | "horarios" | "reservar" | "cancelar" | "web" | "equipo" | null>;
}
