import type { AcuerdoPago } from "../../../domain/pagos/acuerdo-pago.js";

export interface AcuerdoGuardado extends AcuerdoPago {
  id: string;
  barberoId: string;
  /** Desde cuándo rige. */
  desde: Date;
}

/** Acuerdos de pago: solo se agregan, nunca se editan. */
export interface RepositorioAcuerdos {
  /** El último que ya rige en `en` (null si nunca tuvo). */
  vigente(barberiaId: string, barberoId: string, en: Date): Promise<AcuerdoGuardado | null>;
  /** Uno programado para después de `en` (cuando los cambios esperan al próximo periodo). */
  programado(barberiaId: string, barberoId: string, en: Date): Promise<AcuerdoGuardado | null>;
  agregar(datos: { barberiaId: string; barberoId: string; acuerdo: AcuerdoPago; desde: Date; creadoPorId: string | null }): Promise<AcuerdoGuardado>;
  /** Borra los programados a futuro: un cambio nuevo reemplaza al que estaba esperando. */
  quitarProgramados(barberiaId: string, barberoId: string, en: Date): Promise<void>;
  /** Datos de la barbería que hacen falta para validar: si el barbero es suyo, sus servicios y su zona. */
  contexto(barberiaId: string, barberoId: string): Promise<{ zonaHoraria: string; serviciosIds: string[] } | null>;
}
