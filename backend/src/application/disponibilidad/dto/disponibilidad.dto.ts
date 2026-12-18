export interface ConsultaDisponibilidad {
  barberiaId: string;
  barberoId: string;
  servicioId: string;
  /** "AAAA-MM-DD" en hora local de la barbería. */
  fecha: string;
}

export interface HorarioDisponibleDto {
  /** Instante ISO en UTC, lo que el frontend devuelve al reservar. */
  inicio: string;
  fin: string;
  /** "09:30" en hora local, listo para mostrar. */
  hora: string;
  disponible: boolean;
}

export interface RespuestaDisponibilidad {
  fecha: string;
  zonaHoraria: string;
  horarios: HorarioDisponibleDto[];
}
