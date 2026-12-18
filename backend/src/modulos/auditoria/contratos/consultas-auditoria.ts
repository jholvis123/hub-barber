export interface EntradaAuditoria {
  id: string;
  accion: string;
  entidad: string;
  entidadId: string | null;
  barberiaId: string | null;
  detalles: unknown;
  ip: string | null;
  creadoEn: string;
  administrador: { id: string; nombre: string; correo: string } | null;
}

export interface FiltroAuditoria {
  barberiaId?: string;
  /** Paginación hacia atrás: entradas anteriores a esta fecha. */
  antesDe?: Date;
  limite: number;
}

export interface ConsultasAuditoria {
  listar(filtro: FiltroAuditoria): Promise<EntradaAuditoria[]>;
}
