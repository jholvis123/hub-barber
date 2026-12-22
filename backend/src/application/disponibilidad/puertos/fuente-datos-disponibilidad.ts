/** Lo que el caso de uso necesita leer para calcular horarios. */
export interface ContextoDisponibilidad {
  zonaHoraria: string;
  /** Duración del servicio elegido. */
  duracionMin: number;
  /** Opcionales: si la barbería no los define se usan los valores por defecto del caso de uso. */
  intervaloMin?: number;
  anticipacionMinimaMin?: number;
}

export interface FranjaGuardada {
  inicioMin: number;
  finMin: number;
}

export interface TramoOcupado {
  inicio: Date;
  fin: Date;
}

export interface FuenteDatosDisponibilidad {
  /** Devuelve null si la combinación no es válida o está inactiva. */
  obtenerContexto(barberiaId: string, barberoId: string, servicioId: string): Promise<ContextoDisponibilidad | null>;

  /** Franjas laborales del barbero para un día de la semana (0 = domingo). */
  obtenerFranjas(barberoId: string, diaSemana: number): Promise<FranjaGuardada[]>;
  obtenerFranjasSemanales?(barberoId: string): Promise<(FranjaGuardada & { diaSemana: number })[]>;

  /** Reservas activas (pendientes o confirmadas) y bloqueos que se cruzan con [desde, hasta). */
  obtenerOcupados(barberoId: string, desde: Date, hasta: Date): Promise<TramoOcupado[]>;
}
