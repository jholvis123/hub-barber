import type { Logger } from "pino";
import type { NotificadorSellos } from "../../application/fidelidad/puertos/notificador-sellos.js";
import type { ColaTareas } from "../../application/compartido/puertos/cola-tareas.js";
import { TAREA_SELLO_SUMADO, type DatosTareaSelloSumado } from "../../application/compartido/mensajeria/tareas-fidelidad.js";

/** Publica los avisos de la tarjeta de sellos como tareas en la cola. */
export class NotificadorSellosCola implements NotificadorSellos {
  constructor(
    private readonly cola: ColaTareas,
    private readonly logger: Logger,
  ) {}

  async selloSumado(evento: { barberiaId: string; clienteId: string }): Promise<void> {
    const datos: DatosTareaSelloSumado = { barberiaId: evento.barberiaId, clienteId: evento.clienteId };
    try {
      await this.cola.encolar(TAREA_SELLO_SUMADO, datos, { claveUnica: `sello-${evento.clienteId}-${Date.now()}` });
    } catch (error) {
      // El sello ya quedó guardado: si el aviso falla no se deshace.
      this.logger.error({ err: error, ...datos }, "No se pudo encolar el aviso del sello");
    }
  }
}
