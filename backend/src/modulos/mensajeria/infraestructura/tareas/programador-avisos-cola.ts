import type { ColaTareas } from "../../../../compartido/aplicacion/puertos/cola-tareas.js";
import {
  TAREA_RECORDATORIO_RESERVA,
  type DatosTareaRecordatorio,
} from "../../../../compartido/aplicacion/tareas/tareas-reserva.js";
import type { ProgramadorAvisos } from "../../aplicacion/puertos/programador-avisos.js";

export class ProgramadorAvisosCola implements ProgramadorAvisos {
  constructor(private readonly cola: ColaTareas) {}

  async programarRecordatorio(d: { barberiaId: string; reservaId: string; inicio: Date }, cuando: Date): Promise<void> {
    const datos: DatosTareaRecordatorio = { barberiaId: d.barberiaId, reservaId: d.reservaId, inicio: d.inicio.toISOString() };
    // La clave incluye la hora: si la cita se mueve, se programa otro recordatorio y el viejo se descarta solo.
    await this.cola.encolar(TAREA_RECORDATORIO_RESERVA, datos, { ejecutarEn: cuando, claveUnica: `${d.reservaId}@${datos.inicio}` });
  }
}
