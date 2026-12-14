import type { Logger } from "pino";
import type { ColaTareas } from "../../../../compartido/aplicacion/puertos/cola-tareas.js";
import {
  TAREA_CANCELACION_BARBERIA,
  TAREA_RESERVA_CREADA,
  type DatosTareaCancelacionBarberia,
  type DatosTareaReservaCreada,
} from "../../../../compartido/aplicacion/tareas/tareas-reserva.js";
import type { EventoReserva, NotificadorReservas } from "../../aplicacion/puertos/notificador-reservas.js";

/** Publica los eventos de reservas como tareas en la cola. Un fallo se registra, no se propaga. */
export class NotificadorReservasCola implements NotificadorReservas {
  constructor(
    private readonly cola: ColaTareas,
    private readonly logger: Logger,
  ) {}

  async reservaCreada(evento: EventoReserva): Promise<void> {
    const datos: DatosTareaReservaCreada = { barberiaId: evento.barberiaId, reservaId: evento.reservaId };
    try {
      await this.cola.encolar(TAREA_RESERVA_CREADA, datos, { claveUnica: evento.reservaId });
    } catch (error) {
      this.logger.error({ err: error, ...evento }, "No se pudo encolar el aviso de reserva creada");
    }
  }

  async reservaCanceladaPorBarberia(evento: EventoReserva): Promise<void> {
    const datos: DatosTareaCancelacionBarberia = { barberiaId: evento.barberiaId, reservaId: evento.reservaId };
    try {
      await this.cola.encolar(TAREA_CANCELACION_BARBERIA, datos, { claveUnica: `cancelacion-${evento.reservaId}` });
    } catch (error) {
      this.logger.error({ err: error, ...evento }, "No se pudo encolar el aviso de cancelación");
    }
  }
}
