import type { ColaTareas } from "../../../application/compartido/puertos/cola-tareas.js";
import {
  TAREA_RECORDATORIO_RESERVA,
  type DatosTareaRecordatorio,
} from "../../../application/compartido/mensajeria/tareas-reserva.js";
import type { ProgramadorAvisos } from "../../../application/bot-whatsapp/puertos/programador-avisos.js";

export class ProgramadorAvisosCola implements ProgramadorAvisos {
  constructor(private readonly cola: ColaTareas) {}

  async programarRecordatorio(d: { barberiaId: string; reservaId: string; inicio: Date }, cuando: Date): Promise<void> {
    const datos: DatosTareaRecordatorio = { barberiaId: d.barberiaId, reservaId: d.reservaId, inicio: d.inicio.toISOString() };
    // La clave incluye la hora: si la cita se mueve, el recordatorio viejo se descarta.
    await this.cola.encolar(TAREA_RECORDATORIO_RESERVA, datos, { ejecutarEn: cuando, claveUnica: `${d.reservaId}@${datos.inicio}` });
  }
}
