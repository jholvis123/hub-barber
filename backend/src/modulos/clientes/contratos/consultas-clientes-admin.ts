export interface CitaClienteLeida {
  id: string;
  inicio: Date;
  estado: string;
  precioCentavos: number;
  barbero: string;
  servicio: string;
}

export interface ClienteLeido {
  id: string;
  nombre: string | null;
  telefono: string;
  creadoEn: Date;
  /** Todas sus citas en esta barbería, de la más reciente a la más antigua. */
  citas: CitaClienteLeida[];
}

/** Lecturas de clientes para el panel. */
export interface ConsultasClientesAdmin {
  /** Clientes que coinciden con la búsqueda (nombre o teléfono), los de actividad más reciente primero. */
  listar(barberiaId: string, filtro: { buscar?: string; limite: number }): Promise<ClienteLeido[]>;
  obtener(barberiaId: string, clienteId: string): Promise<ClienteLeido | null>;
  /** Moneda de la barbería; null si no existe. */
  moneda(barberiaId: string): Promise<string | null>;
}
