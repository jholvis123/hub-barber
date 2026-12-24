import { TAREA_RECORDATORIO_REDES, type DatosRecordatorioRedes, type RecordatorioRedes } from "../../application/bot-whatsapp/casos/recordatorio-redes.js";
import type { Logger } from "pino";
import type { ColaTareas } from "../../application/compartido/puertos/cola-tareas.js";
import {
  TAREA_AVISO_EQUIPO,
  TAREA_CANCELACION_BARBERIA,
  TAREA_INVITAR_REDES,
  TAREA_RECORDATORIO_RESERVA,
  TAREA_RESERVA_CREADA,
  type DatosTareaAvisoEquipo,
  type DatosTareaCancelacionBarberia,
  type DatosTareaInvitarRedes,
  type DatosTareaRecordatorio,
  type DatosTareaReservaCreada,
} from "../../application/compartido/mensajeria/tareas-reserva.js";
import { TAREA_CIERRE_CAJA, type DatosTareaCierreCaja } from "../../application/compartido/mensajeria/tareas-caja.js";
import { TAREA_SELLO_SUMADO, type DatosTareaSelloSumado } from "../../application/compartido/mensajeria/tareas-fidelidad.js";
import type { AvisarSello } from "../../application/bot-whatsapp/casos/avisar-sello.js";
import type { AvisarCierreCaja } from "../../application/bot-whatsapp/casos/avisar-cierre-caja.js";
import type { AvisarCancelacionBarberia } from "../../application/bot-whatsapp/casos/avisar-cancelacion-barberia.js";
import type { AvisarEquipo } from "../../application/bot-whatsapp/casos/avisar-equipo.js";
import type { EnviarRecordatorio } from "../../application/bot-whatsapp/casos/enviar-recordatorio.js";
import type { InvitarRedes } from "../../application/bot-whatsapp/casos/invitar-redes.js";
import type { NotificarReservaCreada } from "../../application/bot-whatsapp/casos/notificar-reserva-creada.js";
import type { ResultadoAviso } from "../../application/bot-whatsapp/dto/resultado-aviso.dto.js";
import { TAREA_ESPERA_PERSONA, type AtencionWhatsapp, type DatosEsperaPersona } from "../../application/bot-whatsapp/casos/atencion-whatsapp.js";
import { TAREA_VENCE_TRASPASO, type DatosVenceTraspaso } from "../../application/bot-whatsapp/casos/traspasar-citas.js";
import { TAREA_VENCE_ADELANTO, type DatosTareaVenceAdelanto } from "../../application/adelantos/casos/cobrar-adelanto.js";
import { TAREA_VENCE_REUBICACION, type DatosVenceReubicacion } from "../../application/bot-whatsapp/casos/reubicar-citas.js";
import { TAREA_DEMORA_CONSULTA, type ConsultasEquipo, type DatosDemoraConsulta } from "../../application/bot-whatsapp/casos/consultas-equipo.js";
import { TAREA_PREGUNTA_LLEGADA, TAREA_RESUMEN_DIA, type DatosPreguntaLlegada, type DatosResumenDia, type EquipoGuion } from "../../application/bot-whatsapp/casos/equipo-guion.js";

/** Puerta de entrada de las tareas en segundo plano (como las rutas lo son de HTTP). */
export async function registrarTrabajadoresMensajeria(
  cola: ColaTareas,
  casos: {
    notificar: NotificarReservaCreada;
    recordar: EnviarRecordatorio;
    avisarCancelacion: AvisarCancelacionBarberia;
    avisarEquipo: AvisarEquipo;
    avisarCierreCaja: AvisarCierreCaja;
    avisarSello: AvisarSello;
    /** «Síguenos en nuestras redes» tras confirmar la cita. */
    invitarRedes?: InvitarRedes;
    recordatorioRedes?: RecordatorioRedes;
    /** Resumen del día y «¿llegó?» al barbero. */
    equipoGuion?: EquipoGuion;
    consultasEquipo?: Pick<ConsultasEquipo, "avisarDemora">;
    reubicacion?: { vencer: (datos: DatosVenceReubicacion) => Promise<boolean> };
    traspasos?: { vencer: (datos: DatosVenceTraspaso) => Promise<boolean> };
    adelantos?: { vencer: (datos: DatosTareaVenceAdelanto) => Promise<void> };
    /** Fin de la espera de una persona: el bot vuelve con la web. */
    atencion?: Pick<AtencionWhatsapp, "vencerEspera">;
  },
  logger: Logger,
): Promise<void> {
  const registrar = (tarea: string, datos: object, r: ResultadoAviso) => {
    const nivel = r.detalle ? "warn" : "info";
    logger[nivel]({ tarea, ...datos, resultado: r.resultado, destinatarios: r.destinatarios, err: r.detalle }, "Aviso de WhatsApp procesado");
  };

  await cola.procesar<DatosTareaReservaCreada>(TAREA_RESERVA_CREADA, async (datos) => {
    registrar(TAREA_RESERVA_CREADA, datos, await casos.notificar.ejecutar(datos));
    await casos.equipoGuion?.programarLlegada(datos.barberiaId, datos.reservaId)
      .catch((error: unknown) => logger.warn({ err: error, ...datos }, "No se pudo programar la pregunta de llegada"));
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
  await cola.procesar<DatosTareaCierreCaja>(TAREA_CIERRE_CAJA, async (datos) => {
    registrar(TAREA_CIERRE_CAJA, datos, await casos.avisarCierreCaja.ejecutar(datos));
  });
  await cola.procesar<DatosTareaSelloSumado>(TAREA_SELLO_SUMADO, async (datos) => {
    registrar(TAREA_SELLO_SUMADO, datos, await casos.avisarSello.ejecutar(datos));
  });
  const invitarRedes = casos.invitarRedes;
  if (invitarRedes) {
    await cola.procesar<DatosTareaInvitarRedes>(TAREA_INVITAR_REDES, async (datos) => {
      registrar(TAREA_INVITAR_REDES, datos, await invitarRedes.ejecutar(datos));
    });
  }
  const recordatorioRedes = casos.recordatorioRedes;
  if (recordatorioRedes) {
    await cola.procesar<DatosRecordatorioRedes>(TAREA_RECORDATORIO_REDES, async (datos) => {
      logger.info({ tarea: TAREA_RECORDATORIO_REDES, ...datos, enviados: await recordatorioRedes.enviarMes(datos) }, "Recordatorio de redes del mes");
    });
  }
  const consultas = casos.consultasEquipo;
  if (consultas) {
    await cola.procesar<DatosDemoraConsulta>(TAREA_DEMORA_CONSULTA, async (datos) => {
      logger.info({ tarea: TAREA_DEMORA_CONSULTA, ...datos, enviada: await consultas.avisarDemora(datos) }, "Demora de consulta revisada");
    });
  }
  const reubicacion = casos.reubicacion;
  if (reubicacion) {
    await cola.procesar<DatosVenceReubicacion>(TAREA_VENCE_REUBICACION, async (datos) => {
      logger.info({ tarea: TAREA_VENCE_REUBICACION, ...datos, avisado: await reubicacion.vencer(datos) }, "Cambio de barbero sin respuesta revisado");
    });
  }
  const adelantos = casos.adelantos;
  if (adelantos) {
    await cola.procesar<DatosTareaVenceAdelanto>(TAREA_VENCE_ADELANTO, async (datos) => {
      await adelantos.vencer(datos);
      logger.info({ tarea: TAREA_VENCE_ADELANTO, ...datos }, "Plazo del adelanto revisado");
    });
  }
  const traspasos = casos.traspasos;
  if (traspasos) {
    await cola.procesar<DatosVenceTraspaso>(TAREA_VENCE_TRASPASO, async (datos) => {
      logger.info({ tarea: TAREA_VENCE_TRASPASO, ...datos, avisado: await traspasos.vencer(datos) }, "Pedido de traspaso sin respuesta revisado");
    });
  }
  const atencion = casos.atencion;
  if (atencion) {
    await cola.procesar<DatosEsperaPersona>(TAREA_ESPERA_PERSONA, async (datos) => {
      logger.info({ tarea: TAREA_ESPERA_PERSONA, barberiaId: datos.clave.barberiaId, enviada: await atencion.vencerEspera(datos) }, "Espera de persona revisada");
    });
  }
  const equipo = casos.equipoGuion;
  if (equipo) {
    await cola.procesar<DatosResumenDia>(TAREA_RESUMEN_DIA, async (datos) => {
      logger.info({ tarea: TAREA_RESUMEN_DIA, ...datos, enviados: await equipo.enviarResumen(datos) }, "Resumen del día enviado");
    });
    await cola.procesar<DatosPreguntaLlegada>(TAREA_PREGUNTA_LLEGADA, async (datos) => {
      logger.info({ tarea: TAREA_PREGUNTA_LLEGADA, ...datos, enviada: await equipo.preguntarLlegada(datos) }, "Pregunta de llegada procesada");
    });
  }
}
