import type { Logger } from "pino";
import type { ColaTareas } from "../../../../compartido/aplicacion/puertos/cola-tareas.js";
import {
  TAREA_AVISO_EQUIPO,
  TAREA_CANCELACION_BARBERIA,
  TAREA_RESERVA_CREADA,
  type DatosTareaAvisoEquipo,
  type DatosTareaCancelacionBarberia,
  type DatosTareaReservaCreada,
  type EventoEquipo,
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
    // Tareas separadas: si el aviso al cliente se reintenta, el equipo no recibe el suyo dos veces (y al revés).
    await this.encolar(TAREA_RESERVA_CREADA, datos, evento.reservaId, "No se pudo encolar el aviso de reserva creada");
    await this.avisarEquipo(evento, "creada");
  }

  async reservaConfirmadaPorCliente(evento: EventoReserva): Promise<void> {
    await this.avisarEquipo(evento, "confirmada");
  }

  async reservaCanceladaPorCliente(evento: EventoReserva): Promise<void> {
    await this.avisarEquipo(evento, "cancelada");
  }

  async reservaCanceladaPorBarberia(evento: EventoReserva): Promise<void> {
    const datos: DatosTareaCancelacionBarberia = { barberiaId: evento.barberiaId, reservaId: evento.reservaId };
    await this.encolar(TAREA_CANCELACION_BARBERIA, datos, `cancelacion-${evento.reservaId}`, "No se pudo encolar el aviso de cancelación");
  }

  private async avisarEquipo(evento: EventoReserva, tipo: EventoEquipo): Promise<void> {
    const datos: DatosTareaAvisoEquipo = { barberiaId: evento.barberiaId, reservaId: evento.reservaId, evento: tipo };
    // Una cita se crea, se confirma y se cancela una sola vez: la clave evita avisos repetidos.
    await this.encolar(TAREA_AVISO_EQUIPO, datos, `equipo-${tipo}-${evento.reservaId}`, "No se pudo encolar el aviso al equipo");
  }

  private async encolar(tarea: string, datos: object, claveUnica: string, mensajeError: string): Promise<void> {
    try {
      await this.cola.encolar(tarea, datos, { claveUnica });
    } catch (error) {
      this.logger.error({ err: error, ...datos }, mensajeError);
    }
  }
}
