import type { Logger } from "pino";
import type { ColaTareas } from "../../../../compartido/aplicacion/puertos/cola-tareas.js";
import {
  TAREA_AVISO_EQUIPO,
  TAREA_CANCELACION_BARBERIA,
  TAREA_RECORDATORIO_RESERVA,
  TAREA_RESERVA_CREADA,
  type DatosTareaAvisoEquipo,
  type DatosTareaCancelacionBarberia,
  type DatosTareaRecordatorio,
  type DatosTareaReservaCreada,
} from "../../../../compartido/aplicacion/tareas/tareas-reserva.js";
import type { AvisarCancelacionBarberia } from "../../aplicacion/casos-uso/avisar-cancelacion-barberia.js";
import type { AvisarEquipo } from "../../aplicacion/casos-uso/avisar-equipo.js";
import type { EnviarRecordatorio } from "../../aplicacion/casos-uso/enviar-recordatorio.js";
import type { NotificarReservaCreada } from "../../aplicacion/casos-uso/notificar-reserva-creada.js";
import type { ResultadoAviso } from "../../aplicacion/dto/resultado-aviso.dto.js";

/**
 * Puerta de entrada de las tareas en segundo plano (como las rutas lo son de HTTP).
 * Si un caso de uso lanza, la cola reintenta la tarea más tarde.
 */
export async function registrarTrabajadoresMensajeria(
  cola: ColaTareas,
  casos: {
    notificar: NotificarReservaCreada;
    recordar: EnviarRecordatorio;
    avisarCancelacion: AvisarCancelacionBarberia;
    avisarEquipo: AvisarEquipo;
  },
  logger: Logger,
): Promise<void> {
  const registrar = (tarea: string, datos: object, r: ResultadoAviso) => {
    const nivel = r.detalle ? "warn" : "info";
    logger[nivel]({ tarea, ...datos, resultado: r.resultado, destinatarios: r.destinatarios, err: r.detalle }, "Aviso de WhatsApp procesado");
  };

  await cola.procesar<DatosTareaReservaCreada>(TAREA_RESERVA_CREADA, async (datos) => {
    registrar(TAREA_RESERVA_CREADA, datos, await casos.notificar.ejecutar(datos));
  });
  await cola.procesar<DatosTareaRecordatorio>(TAREA_RECORDATORIO_RESERVA, async (datos) => {
    registrar(TAREA_RECORDATORIO_RESERVA, datos, await casos.recordar.ejecutar(datos));
  });
  await cola.procesar<DatosTareaCancelacionBarberia>(TAREA_CANCELACION_BARBERIA, async (datos) => {
    registrar(TAREA_CANCELACION_BARBERIA, datos, await casos.avisarCancelacion.ejecutar(datos));
  });
  await cola.procesar<DatosTareaAvisoEquipo>(TAREA_AVISO_EQUIPO, async (datos) => {
    registrar(TAREA_AVISO_EQUIPO, datos, await casos.avisarEquipo.ejecutar(datos));
  });
}
