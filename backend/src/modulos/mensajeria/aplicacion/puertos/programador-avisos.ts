/** Agenda avisos futuros (ej. el recordatorio unas horas antes de la cita). */
export interface ProgramadorAvisos {
  programarRecordatorio(datos: { barberiaId: string; reservaId: string; inicio: Date }, cuando: Date): Promise<void>;
}
