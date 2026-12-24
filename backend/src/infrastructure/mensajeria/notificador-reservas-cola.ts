import type { Logger } from "pino";
import type { ColaTareas } from "../../application/compartido/puertos/cola-tareas.js";
import {
  TAREA_AVISO_EQUIPO,
  TAREA_CANCELACION_BARBERIA,
  TAREA_INVITAR_REDES,
  TAREA_RESERVA_CREADA,
  type DatosTareaAvisoEquipo,
  type DatosTareaCancelacionBarberia,
  type DatosTareaInvitarRedes,
  type DatosTareaReservaCreada,
  type EventoEquipo,
} from "../../application/compartido/mensajeria/tareas-reserva.js";
import type { EventoReserva, NotificadorReservas } from "../../application/reservas/puertos/notificador-reservas.js";
import { SEGUNDOS_TRAS_CONFIRMAR } from "../../application/bot-whatsapp/casos/invitar-redes.js";

/** Publica los eventos de reservas como tareas en la cola. */
export class NotificadorReservasCola implements NotificadorReservas {
  constructor(
    private readonly cola: ColaTareas,
    private readonly logger: Logger,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  async reservaCreada(evento: EventoReserva): Promise<void> {
    const datos: DatosTareaReservaCreada = { barberiaId: evento.barberiaId, reservaId: evento.reservaId };
    // Tareas separadas para no duplicar avisos al reintentar.
    await this.encolar(TAREA_RESERVA_CREADA, datos, evento.reservaId, "No se pudo encolar el aviso de reserva creada");
    await this.avisarEquipo(evento, "creada");
    // Si nació confirmada (en el chat), invita a seguir las redes; si está pendiente, la tarea no hace nada.
    await this.invitarRedes(evento, "creada");
  }

  async reservaConfirmada(evento: EventoReserva): Promise<void> {
    await this.avisarEquipo(evento, "confirmada");
    await this.invitarRedes(evento, "confirmada");
  }

  async reservaCanceladaPorCliente(evento: EventoReserva): Promise<void> {
    await this.avisarEquipo(evento, "cancelada");
  }

  async adelantoVerificado(evento: EventoReserva): Promise<void> {
    await this.avisarEquipo(evento, "pagada");
    await this.invitarRedes(evento, "pagada");
  }

  async reservaCanceladaPorBarberia(evento: EventoReserva): Promise<void> {
    const datos: DatosTareaCancelacionBarberia = { barberiaId: evento.barberiaId, reservaId: evento.reservaId };
    await this.encolar(TAREA_CANCELACION_BARBERIA, datos, `cancelacion-${evento.reservaId}`, "No se pudo encolar el aviso de cancelación");
    await this.avisarEquipo(evento, "cancelada");
  }

  private async avisarEquipo(evento: EventoReserva, tipo: EventoEquipo): Promise<void> {
    const datos: DatosTareaAvisoEquipo = { barberiaId: evento.barberiaId, reservaId: evento.reservaId, evento: tipo };
    // Una cita se crea, se confirma y se cancela una sola vez: la clave evita avisos repetidos.
    await this.encolar(TAREA_AVISO_EQUIPO, datos, `equipo-${tipo}-${evento.reservaId}`, "No se pudo encolar el aviso al equipo");
  }

  /** Unos segundos después, para que llegue como segundo mensaje tras el de «cita confirmada». */
  private async invitarRedes(evento: EventoReserva, origen: "creada" | "confirmada" | "pagada"): Promise<void> {
    const datos: DatosTareaInvitarRedes = { barberiaId: evento.barberiaId, reservaId: evento.reservaId };
    try {
      await this.cola.encolar(TAREA_INVITAR_REDES, datos, {
        claveUnica: `redes-${origen}-${evento.reservaId}`, ejecutarEn: new Date(this.ahora().getTime() + SEGUNDOS_TRAS_CONFIRMAR * 1000),
      });
    } catch (error) {
      this.logger.error({ err: error, ...datos }, "No se pudo encolar la invitación a las redes");
    }
  }

  private async encolar(tarea: string, datos: object, claveUnica: string, mensajeError: string): Promise<void> {
    try {
      await this.cola.encolar(tarea, datos, { claveUnica });
    } catch (error) {
      this.logger.error({ err: error, ...datos }, mensajeError);
    }
  }
}
