/** Quién hace una operación del panel; se anota en la auditoría. */
export interface Actor {
  administradorId: string;
  ip: string | null;
}
