import { leerFicha } from "../../../domain/guion-bot/ficha-bot.js";
import { aprenderPregunta, idBotonConsulta, leerBotonConsulta, MAX_CONSULTAS_ABIERTAS, MINUTOS_DEMORA_CONSULTA,
  RESPUESTA_RAPIDA } from "../../../domain/guion-bot/consulta-equipo.js";
import type { ColaTareas } from "../../compartido/puertos/cola-tareas.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { MensajeEntrante } from "../mensajes/mensaje-entrante.js";
import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import { presentacionInteractiva } from "../mensajes/presentacion.js";
import { dentroDeVentana } from "../mensajes/ventana-conversacion.js";
import type { ClaveAtencion } from "../puertos/atencion-whatsapp.js";
import type { ConsultaEquipo, RepositorioConsultas } from "../puertos/consultas-equipo.js";
import { numeroParaVentana, type BarberiaMensajeria, type DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { RepositorioFichas } from "../puertos/repositorio-guion.js";
import type { AvisosGuion } from "./avisos-guion.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";

export const TAREA_DEMORA_CONSULTA = "consulta-equipo-demora";

export interface DatosDemoraConsulta {
  barberiaId: string;
  consultaId: string;
}

export interface DependenciasConsultasEquipo {
  repo: RepositorioConsultas;
  directorio: Pick<DirectorioBarberias, "telefonoDueno" | "porId">;
  registro: Pick<RegistroMensajes, "ultimoEntrante">;
  enviador: Pick<EnviadorMensajes, "enviar">;
  avisos: Pick<AvisosGuion, "consulta">;
  fichas: Pick<RepositorioFichas, "leer" | "guardar">;
  /** Pasa la conversación del cliente a una persona (bandeja del panel). */
  atencion?: { pedirPersona(clave: ClaveAtencion): Promise<unknown>; avisar(clave: ClaveAtencion): Promise<unknown> };
  cola: Pick<ColaTareas, "encolar">;
  reloj: Reloj;
  /** Enlace firmado a la agenda web para ese cliente. */
  enlaceReserva: (barberia: BarberiaMensajeria, telefono: string, nombre: string | null) => Promise<string>;
}

type Responder = (mensaje: MensajeSaliente) => Promise<boolean>;

const primerNombre = (nombre: string | null) => nombre?.trim().split(/\s+/)[0] || null;
const quien = (c: Pick<ConsultaEquipo, "nombreCliente" | "cliente">) => primerNombre(c.nombreCliente) ?? "el cliente";
const conTelefono = (c: Pick<ConsultaEquipo, "nombreCliente" | "cliente">) => {
  const tel = c.cliente.startsWith("+") ? `${c.cliente.slice(0, 5)}•• ••• ${c.cliente.slice(-2)}` : null;
  return c.nombreCliente ? `*${c.nombreCliente}*${tel ? ` · ${tel}` : ""}` : tel ?? "Un cliente";
};

/**
 * Lo que el bot no entendió se le pregunta al dueño por WhatsApp. El dueño responde citando el aviso
 * (o con un botón), el bot se lo envía al cliente y, si el dueño quiere, lo guarda como pregunta propia.
 */
export class ConsultasEquipo {
  constructor(private readonly d: DependenciasConsultasEquipo) {}

  /** Abre una consulta y avisa al dueño. false si no hay a quién preguntar o no se pudo avisar. */
  async abrir(barberia: BarberiaMensajeria, cliente: { telefono: string; nombre: string | null }, pregunta: string): Promise<boolean> {
    if (!barberia.phoneNumberId) return false;
    const dueno = await this.d.directorio.telefonoDueno(barberia.id);
    if (!dueno || dueno === cliente.telefono) return false;
    const ahora = this.d.reloj.ahora();
    if (await this.d.repo.abiertasDe(barberia.id, cliente.telefono, new Date(+ahora - 3_600_000)) >= MAX_CONSULTAS_ABIERTAS) return false;
    const consulta = await this.d.repo.crear({ barberiaId: barberia.id, phoneNumberId: barberia.phoneNumberId, cliente: cliente.telefono,
      nombreCliente: cliente.nombre?.trim().slice(0, 80) || null, pregunta: pregunta.slice(0, 300), dueno }, ahora);
    const aviso: MensajeSaliente = {
      tipo: "botones",
      cuerpo: `*Consulta #${consulta.numero} de un cliente*\n${conTelefono(consulta)} pregunta:\n\n«${consulta.pregunta}»`,
      pie: "Responde citando este mensaje y se lo envío tal cual.",
      botones: [
        { id: idBotonConsulta("si", consulta.id), titulo: "Sí, se puede" },
        { id: idBotonConsulta("no", consulta.id), titulo: "No, por ahora" },
        { id: idBotonConsulta("yo", consulta.id), titulo: "Le escribo yo" },
      ],
    };
    const id = await this.d.avisos.consulta(barberia, dueno, aviso, [`Consulta #${consulta.numero} de un cliente`,
      consulta.nombreCliente ?? consulta.cliente, consulta.pregunta.slice(0, 120), "Responde citando este mensaje"]).catch(() => false as const);
    // Si el aviso no sale (el dueño no le escribió al bot en 24 h y no hay plantilla del equipo), la consulta
    // igual queda abierta: aparece pendiente en la bandeja del panel y el equipo le responde desde ahí.
    if (id === false) {
      const enBandeja = await this.d.atencion?.avisar({ barberiaId: barberia.id, phoneNumberId: barberia.phoneNumberId,
        destinatario: cliente.telefono }).then(() => true, () => false);
      if (!enBandeja) {
        await this.d.repo.borrar(consulta.id);
        return false;
      }
    }
    if (id) await this.d.repo.anotarAviso(consulta.id, id);
    await this.d.cola.encolar(TAREA_DEMORA_CONSULTA, { barberiaId: barberia.id, consultaId: consulta.id } satisfies DatosDemoraConsulta,
      { ejecutarEn: new Date(+ahora + MINUTOS_DEMORA_CONSULTA * 60_000), claveUnica: consulta.id }).catch(() => {});
    return true;
  }

  /**
   * Mensaje del dueño: un botón de consulta o una respuesta que cita el aviso.
   * Devuelve false si no tiene que ver con una consulta (sigue el flujo normal).
   */
  async delEquipo(barberia: BarberiaMensajeria, mensaje: MensajeEntrante, responder: Responder): Promise<boolean> {
    const boton = leerBotonConsulta(mensaje.botonId);
    const consulta = boton ? await this.d.repo.porId(barberia.id, boton.consultaId)
      : mensaje.citaId ? await this.d.repo.porAviso(barberia.id, mensaje.citaId) : null;
    if (!consulta) {
      if (boton) await responder({ tipo: "texto", texto: "No encontré esa consulta." });
      return !!boton;
    }
    if (consulta.dueno !== mensaje.telefono) {
      await responder({ tipo: "texto", texto: "Esa consulta no es para este número." });
      return true;
    }
    const accion = boton?.accion;
    if (accion === "guardar" || accion === "solo") return this.guardar(barberia, consulta, accion === "guardar", responder);
    if (consulta.estado !== "abierta") {
      await responder({ tipo: "texto", texto: consulta.estado === "persona"
        ? `La consulta #${consulta.numero} ya la tomaste tú. Escríbele a ${quien(consulta)} desde la Bandeja del panel.`
        : `La consulta #${consulta.numero} ya fue respondida.` });
      return true;
    }
    const ahora = this.d.reloj.ahora();
    const clave: ClaveAtencion = { barberiaId: barberia.id, phoneNumberId: consulta.phoneNumberId, destinatario: consulta.cliente };
    const ultimo = await this.d.registro.ultimoEntrante(barberia.id, consulta.cliente, numeroParaVentana(barberia));
    const abierta = dentroDeVentana(ultimo, ahora);
    if (accion === "yo") {
      if (!await this.d.repo.cerrar(consulta.id, "persona", null, ahora)) return this.yaCerrada(consulta, responder);
      await this.d.atencion?.pedirPersona(clave);
      if (abierta) {
        await this.d.enviador.enviar(barberia, consulta.cliente, { tipo: "texto",
          texto: `Alguien del equipo de *${barberia.nombre}* te escribirá por aquí en un momento.` }).catch(() => false);
      }
      await responder({ tipo: "texto", texto: `Listo. El bot dejó de responderle a ${quien(consulta)}: escríbele desde la Bandeja del panel.` });
      return true;
    }
    const texto = accion ? RESPUESTA_RAPIDA[accion] : mensaje.texto?.trim().slice(0, 600);
    if (!texto) {
      await responder({ tipo: "texto", texto: `Respóndeme con texto, citando la consulta #${consulta.numero}.` });
      return true;
    }
    if (!abierta) {
      await responder({ tipo: "texto", texto: `${quien(consulta)} escribió hace más de 24 horas y WhatsApp no deja escribirle ahora. Contáctalo por otro medio.` });
      return true;
    }
    if (!await this.d.repo.cerrar(consulta.id, "respondida", texto, ahora)) return this.yaCerrada(consulta, responder);
    const url = await this.d.enlaceReserva(barberia, consulta.cliente, consulta.nombreCliente);
    const cuerpo = `Te respondo de parte del equipo de *${barberia.nombre}*:\n\n«${texto}»`;
    const enviada = await this.d.enviador.enviar(barberia, consulta.cliente, presentacionInteractiva(barberia.ajustesWhatsapp)
      ? { tipo: "enlace", cuerpo, textoBoton: "Reservar en la web", url } : { tipo: "texto", texto: cuerpo }).catch(() => false);
    if (!enviada) {
      await responder({ tipo: "texto", texto: `No pude enviarle tu respuesta a ${quien(consulta)}. Escríbele desde la Bandeja del panel.` });
      return true;
    }
    await responder({
      tipo: "botones",
      cuerpo: `Listo, se lo envié a ${quien(consulta)}.\n\n¿Guardo esta respuesta para cuando otro cliente pregunte lo mismo?`,
      botones: [{ id: idBotonConsulta("guardar", consulta.id), titulo: "Guardar respuesta" }, { id: idBotonConsulta("solo", consulta.id), titulo: "Solo esta vez" }],
    });
    return true;
  }

  /** 15 minutos sin respuesta: el cliente sabe que el equipo está ocupado y que no hace falta que vuelva a escribir. */
  async avisarDemora({ barberiaId, consultaId }: DatosDemoraConsulta): Promise<boolean> {
    const [barberia, consulta] = await Promise.all([this.d.directorio.porId(barberiaId), this.d.repo.porId(barberiaId, consultaId)]);
    if (!barberia?.phoneNumberId || consulta?.estado !== "abierta") return false;
    const ahora = this.d.reloj.ahora();
    const ultimo = await this.d.registro.ultimoEntrante(barberiaId, consulta.cliente, numeroParaVentana(barberia));
    if (!dentroDeVentana(ultimo, ahora) || !await this.d.repo.marcarDemora(consultaId, ahora)) return false;
    const cuerpo = "El equipo está ocupado en este momento. Te responderán por aquí apenas puedan; no hace falta que vuelvas a escribir.";
    return this.d.enviador.enviar(barberia, consulta.cliente, presentacionInteractiva(barberia.ajustesWhatsapp)
      ? { tipo: "botones", cuerpo, botones: [{ id: "m:servicios", titulo: "Servicios y precios" }, { id: "m:web", titulo: "Reservar en la web" }] }
      : { tipo: "texto", texto: cuerpo }).catch(() => false);
  }

  private async guardar(barberia: BarberiaMensajeria, consulta: ConsultaEquipo, guardar: boolean, responder: Responder): Promise<boolean> {
    if (consulta.estado !== "respondida" || !consulta.respuesta) {
      await responder({ tipo: "texto", texto: "Esa consulta todavía no tiene respuesta." });
      return true;
    }
    if (!guardar) {
      await responder({ tipo: "texto", texto: "Listo, no la guardé." });
      return true;
    }
    const guardada = await this.d.fichas.leer(barberia.id);
    const resultado = aprenderPregunta(leerFicha(guardada?.ficha), consulta.pregunta, consulta.respuesta);
    if (resultado === "llena") {
      await responder({ tipo: "texto", texto: "Ya tienes 20 preguntas propias guardadas. Borra alguna en el panel (Ficha del bot) y vuelve a tocar «Guardar respuesta»." });
      return true;
    }
    await this.d.fichas.guardar(barberia.id, resultado.ficha);
    await responder({ tipo: "texto", texto: resultado.resultado === "nueva"
      ? "Guardada en *Preguntas propias*. La próxima vez respondo solo. Puedes editarla o borrarla en el panel, en Ficha del bot."
      : "Actualicé la respuesta que ya tenía guardada para esa pregunta." });
    return true;
  }

  private async yaCerrada(consulta: ConsultaEquipo, responder: Responder): Promise<boolean> {
    await responder({ tipo: "texto", texto: `La consulta #${consulta.numero} ya fue atendida.` });
    return true;
  }
}
