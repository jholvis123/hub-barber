/** Claves de caché de react-query, en un solo lugar para invalidar sin equivocarse. */
export const claves = {
  sesion: ["sesion"] as const,
  barberias: ["barberias"] as const,
  barberia: (id: string) => ["barberias", id] as const,
  servicios: (barberiaId: string) => ["barberias", barberiaId, "servicios"] as const,
  barberos: (barberiaId: string) => ["barberias", barberiaId, "barberos"] as const,
  barbero: (barberiaId: string, barberoId: string) => ["barberias", barberiaId, "barberos", barberoId] as const,
  horario: (barberiaId: string, barberoId: string) => ["barberias", barberiaId, "barberos", barberoId, "horario"] as const,
  bloqueos: (barberiaId: string, barberoId: string) => ["barberias", barberiaId, "barberos", barberoId, "bloqueos"] as const,
  duenos: (barberiaId: string) => ["barberias", barberiaId, "duenos"] as const,
  miBarberia: ["mi-barberia"] as const,
  reglas: (barberiaId: string) => ["barberias", barberiaId, "reglas"] as const,
  usuarios: ["usuarios"] as const,
  actividad: (barberiaId?: string) => ["actividad", barberiaId ?? "todas"] as const,
};
