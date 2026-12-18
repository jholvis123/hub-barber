import type { Logger } from "pino";
import type { NotificadorCaja } from "../../application/caja/puertos/notificador-caja.js";
import type { ColaTareas } from "../../application/compartido/puertos/cola-tareas.js";
import { TAREA_CIERRE_CAJA, type DatosTareaCierreCaja } from "../../application/compartido/mensajeria/tareas-caja.js";

/** Publica los eventos de la caja como tareas en la cola. */
export class NotificadorCajaCola implements NotificadorCaja {
  constructor(
    private readonly cola: ColaTareas,
    private readonly logger: Logger,
  ) {}

  async cajaCerrada(evento: { barberiaId: string; cajaId: string }): Promise<void> {
    const datos: DatosTareaCierreCaja = { barberiaId: evento.barberiaId, cajaId: evento.cajaId };
    try {
      // La clave incluye la hora: si se reabre y se vuelve a cerrar, el dueño recibe el nuevo resumen.
      await this.cola.encolar(TAREA_CIERRE_CAJA, datos, { claveUnica: `caja-${evento.cajaId}-${Date.now()}` });
    } catch (error) {
      // El cierre ya quedó guardado: si el aviso falla no se deshace.
      this.logger.error({ err: error, ...datos }, "No se pudo encolar el aviso de cierre de caja");
    }
  }
}
