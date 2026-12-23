import type { EstadoTraspaso, MotivoReubicacion } from "../../../domain/reservas/reubicacion.js";

export interface TraspasoCitas {
  id: string;
  barberiaId: string;
  barberoOrigenId: string;
  barberoDestinoId: string;
  /** Día local AAAA-MM-DD. */
  fecha: string;
  motivo: MotivoReubicacion;
  estado: EstadoTraspaso;
}

export interface RepositorioTraspasos {
  /** null si ese barbero ya tiene un pedido pendiente para ese día. */
  crear(t: Omit<TraspasoCitas, "id" | "estado">): Promise<TraspasoCitas | null>;
  obtener(barberiaId: string, id: string): Promise<TraspasoCitas | null>;
  /** Pedidos de ese barbero y día, para no volver a ofrecer a quien ya dijo que no. */
  delDia(barberiaId: string, barberoOrigenId: string, fecha: string): Promise<TraspasoCitas[]>;
  /** El pedido pendiente más reciente dirigido a ese barbero. */
  pendientePara(barberiaId: string, barberoDestinoId: string, desde: Date): Promise<TraspasoCitas | null>;
  /** Pasa de pendiente a `a` solo si sigue pendiente: dos toques a la vez no hacen dos cambios. */
  cerrar(barberiaId: string, id: string, a: Exclude<EstadoTraspaso, "pendiente">, ahora: Date): Promise<boolean>;
}
