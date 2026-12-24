import type { NuevoCobro } from "./repositorio-cobros.js";

export interface ServicioCitaRapida {
  id: string;
  nombre: string;
  duracionMin: number;
  precioCentavos: number;
}

export interface OpcionesCitaRapida {
  moneda: string;
  servicios: ServicioCitaRapida[];
  barberos: { id: string; nombre: string }[];
}

export interface RepositorioCitaRapida {
  /** Servicios y barberos activos de la barbería, en el orden del panel. */
  opciones(barberiaId: string): Promise<OpcionesCitaRapida | null>;
  /**
   * En una sola transacción: el cliente de paso de la barbería, la cita ya atendida (con el id dado) y su cobro.
   * Lanza ErrorConflicto si ese id ya se usó (el mismo botón tocado dos veces).
   */
  registrar(datos: {
    reservaId: string;
    barberiaId: string;
    barberoId: string;
    servicioId: string;
    inicio: Date;
    fin: Date;
    cobro: Omit<NuevoCobro, "reservaId" | "barberiaId" | "barberoId">;
  }): Promise<void>;
}
