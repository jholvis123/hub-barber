import type { EstadoPropuesta, MotivoReubicacion } from "../../../domain/reservas/reubicacion.js";

export interface PropuestaReubicacion {
  id: string;
  barberiaId: string;
  reservaId: string;
  barberoOriginalId: string;
  inicio: Date;
  barberoPropuestoId: string | null;
  motivo: MotivoReubicacion;
  estado: EstadoPropuesta;
  /** Teléfono del cliente: solo él puede responder su propuesta. */
  telefono: string;
}

export interface RepositorioPropuestasReubicacion {
  /** Crea la propuesta; null si esa cita ya tiene una abierta (no se le escribe dos veces al cliente). */
  crear(p: Omit<PropuestaReubicacion, "id">): Promise<PropuestaReubicacion | null>;
  obtener(barberiaId: string, id: string): Promise<PropuestaReubicacion | null>;
  /** Pasa de `de` a `a` solo si sigue en `de`: dos toques a la vez no hacen dos cambios. */
  avanzar(barberiaId: string, id: string, de: EstadoPropuesta, a: EstadoPropuesta, ahora: Date): Promise<boolean>;
}
