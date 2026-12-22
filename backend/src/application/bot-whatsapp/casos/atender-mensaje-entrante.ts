import type { FirmadorEnlaces } from "../../compartido/puertos/firmador-enlaces.js";
import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import { botonEquipo, interpretarMensaje } from "../mensajes/interpretar-mensaje.js";
import { dentroDeVentana } from "../mensajes/ventana-conversacion.js";
import type { AccionesEquipo } from "../puertos/acciones-equipo.js";
import { numeroParaVentana } from "../puertos/directorio-barberias.js";
import { BOTON_MAS_OPCIONES, comandoDeBoton, fotoLocal, listaMasOpciones, presentacionInteractiva, respuestaConOpciones, tarjetaBienvenida } from "../mensajes/presentacion.js";
import * as textos from "../mensajes/textos.js";
import type { MensajeEntrante } from "../mensajes/mensaje-entrante.js";
import type { ConfigMensajeria } from "../puertos/config-mensajeria.js";
import type { BarberiaMensajeria, DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import { armarAviso, enlaceReserva } from "./armar-aviso.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";
import type { ConversarWhatsapp } from "./conversar-whatsapp.js";
import type { AtencionWhatsapp } from "./atencion-whatsapp.js";
import type { ImagenAlmacen, MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import type { ClaveAtencion } from "../puertos/atencion-whatsapp.js";
import { EDAD_MAX_EVENTO_CHAT_MS, type ProteccionChatWhatsapp } from "../puertos/proteccion-chat-whatsapp.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import { normalizarChat, redactarCredenciales } from "../mensajes/lenguaje-conversacion.js";
import type { MedicionChat } from "../puertos/medicion-chat.js";
import type { ResultadoInterpretacion } from "../puertos/interpretador-conversacion.js";
import { detalleSellos, filaSellos } from "../mensajes/textos-sellos.js";
import type { TarjetaSellosDto } from "../../fidelidad/dto/tarjeta-sellos.dto.js";
import { etiquetaHora, fechaLocal, minutoLocal } from "../../../domain/compartido/zona-horaria.js";

type ResponderChat = (mensaje: MensajeSaliente) => Promise<boolean>;

export type ResultadoAtencion =
  | "barberia-desconocida"
  | "duplicado"
  | "limitada"
  | "atencion-humana"
  | "invitacion-enviada"
  | "equipo-saludado"
  | "conversacion-atendida"
  | "cancelacion-desactivada"
  | "confirmada"
  | "cancelada"
  | "reserva-no-encontrada"
  | "reserva-no-modificable"
  | "accion-equipo";

export interface DependenciasAtender {
  directorio: DirectorioBarberias;
  registro: RegistroMensajes;
  reservas: ReservasCliente;
  firmador: FirmadorEnlaces;
  enviador: EnviadorMensajes;
  config: Pick<ConfigMensajeria, "urlFrontend">;
  conversar?: ConversarWhatsapp;
  atencion?: AtencionWhatsapp;
  proteccion?: { control: ProteccionChatWhatsapp; reloj: Reloj };
  medicion?: MedicionChat;
  fotoServicio?: (barberiaId: string, servicioId: string) => Promise<ImagenAlmacen | undefined>;
  tarjetaSellos?: (barberiaId: string, telefono: string) => Promise<TarjetaSellosDto | null>;
  imagenSellos?: (tarjeta: TarjetaSellosDto, color: string | null) => Promise<Uint8Array>;
  ultimasVisitas?: (barberiaId: string, telefono: string) => Promise<{ inicio: Date; servicio: { nombre: string }; barbero: { nombre: string } }[]>;
  agendaEquipo?: (barberia: BarberiaMensajeria, telefono: string) => Promise<{ inicio: Date; servicio: string; barbero: string }[] | null>;
  transcribir?: (clave: ClaveAtencion, operacion: string, audioId: string, vigente: () => Promise<boolean>) => Promise<string | null>;
  /** Confirmar o cancelar desde el aviso al barbero y al dueño. */
  equipo?: AccionesEquipo;
}

/** El bot: responde cada mensaje que llega al WhatsApp de una barbería. */
export class AtenderMensajeEntrante {
  constructor(private readonly d: DependenciasAtender) {}

  async ejecutar(mensaje: MensajeEntrante): Promise<ResultadoAtencion> {
    const barberia = await this.d.directorio.porPhoneNumberId(mensaje.phoneNumberId);
    if (!barberia || (barberia.messagingAccountId && barberia.messagingAccountId !== mensaje.messagingAccountId)) return "barberia-desconocida";
    // Meta tiene resolución de segundos. Un evento anterior a la nueva conexión no pertenece a su titular.
    if (barberia.verificadaWhatsappEn && +mensaje.recibidoEn < Math.floor(+barberia.verificadaWhatsappEn / 1000) * 1000) {
      return "barberia-desconocida";
    }

    const ambito = { barberiaId: barberia.id, phoneNumberId: mensaje.phoneNumberId, destinatario: mensaje.telefono };
    const destinatario = await this.d.atencion?.identificar(ambito, mensaje.bsuid) ?? mensaje.telefono;
    const texto = [...(mensaje.texto ?? "")];
    const seguro = { ...mensaje, telefono: destinatario, nombrePerfil: mensaje.nombrePerfil ? redactarCredenciales(mensaje.nombrePerfil) : null };
    const esNuevo = await this.d.registro.registrarEntrante(barberia.id, { ...seguro, telefono: destinatario,
      texto: mensaje.tipo === "audio" ? "[Nota de voz]" : mensaje.texto === null ? null : texto.length > 1000 ? "[Mensaje demasiado largo]" : redactarCredenciales(mensaje.texto) });
    if (!esNuevo) return "duplicado";
    this.d.medicion?.identificar(barberia.id);
    if (!this.d.atencion && barberia.ajustesWhatsapp?.atencionHumana) return "atencion-humana";
    const clave = { ...ambito, destinatario };
    const proteccion = this.d.proteccion;
    if (!proteccion) return this.procesar(barberia, seguro, clave);
    const admision = await proteccion.control.admitir(clave, texto.length, proteccion.reloj.ahora(), mensaje.recibidoEn);
    if (!("operacion" in admision)) {
      if (admision.avisar) {
        const revision = await this.d.atencion?.iniciar(clave, barberia, "");
        if (revision !== null && revision !== undefined) {
          const texto = admision.motivo === "longitud" ? "Tu mensaje es demasiado largo. Envía una consulta más breve."
            : "Recibí varios mensajes seguidos. Intenta de nuevo más tarde.";
          const enviada = await this.d.atencion?.automatico(clave, revision, barberia.messagingAccountId,
            () => this.d.enviador.enviar(barberia, destinatario, { tipo: "texto", texto }));
          if (enviada) this.d.medicion?.respuesta("reglas");
        }
      }
      return "limitada";
    }
    try {
      return await this.procesar(barberia, seguro, clave, admision.operacion, admision.memoriaMensajes, admision.memoriaHoras);
    } finally {
      await proteccion.control.liberar(clave, admision.operacion);
    }
  }

  private async procesar(barberia: BarberiaMensajeria, mensaje: MensajeEntrante, clave: ClaveAtencion, operacion?: string, memoriaMensajes?: number,
    memoriaHoras?: number): Promise<ResultadoAtencion> {
    const revisionInicial = await this.d.atencion?.iniciar(clave, barberia, mensaje.texto ?? "");
    if (revisionInicial === null) return "atencion-humana";
    let revision = revisionInicial;
    const proteccion = this.d.proteccion;
    const vigente = async () => {
      if (!operacion || !proteccion) return true;
      const ahora = proteccion.reloj.ahora();
      return +ahora - +mensaje.recibidoEn < EDAD_MAX_EVENTO_CHAT_MS && proteccion.control.vigente(clave, operacion, ahora, revision);
    };
    let motor: ResultadoInterpretacion["motor"] = "reglas";
    let modelo: string | undefined;
    const responder: ResponderChat = async (saliente) => {
      const enviar = async () => {
        if (!await vigente()) return false;
        return this.d.enviador.enviar(barberia, clave.destinatario, saliente);
      };
      const enviada = await (this.d.atencion && revision !== undefined
        ? this.d.atencion.automatico(clave, revision, barberia.messagingAccountId, enviar) : enviar());
      if (enviada) this.d.medicion?.respuesta(motor, motor === "reglas" ? null : modelo);
      return enviada;
    };
    if (!mensaje.telefono.startsWith("+")) {
      await proteccion?.control.registrar(barberia.id, "reglas:sin-telefono", proteccion.reloj.ahora()).catch(() => {});
      const texto = `Para reservar o consultar una cita, entra a ${new URL(`/${barberia.slug}`, this.d.config.urlFrontend).href} o escribe «quiero hablar con una persona».`;
      return await responder({ tipo: "texto", texto }) ? "invitacion-enviada" : "atencion-humana";
    }

    const deEquipo = this.d.equipo && botonEquipo(mensaje);
    if (deEquipo) return this.accionEquipo(barberia, mensaje, deEquipo, responder, vigente);

    const intencion = interpretarMensaje(mensaje);
    if (intencion.tipo === "reservar") {
      if (await this.d.directorio.esDelEquipo(barberia.id, mensaje.telefono)) {
        await proteccion?.control.registrar(barberia.id, "reglas:numero-equipo", proteccion.reloj.ahora()).catch(() => {});
        const pideAgenda = /^(?:(?:ver |resumen de )?(?:mi |la )?agenda(?: de hoy)?|mis citas de hoy)$/.test(normalizarChat(mensaje.texto ?? ""));
        const agenda = pideAgenda ? await this.d.agendaEquipo?.(barberia, mensaje.telefono) : null;
        const salida: MensajeSaliente = agenda ? { tipo: "texto", texto: agenda.length
          ? `Hoy tienes ${agenda.length} ${agenda.length === 1 ? "cita" : "citas"}:\n${agenda.slice(0, 12).map(({ inicio, servicio, barbero }) =>
            `${etiquetaHora(minutoLocal(inicio, barberia.zonaHoraria))} · ${servicio} · ${barbero}`).join("\n")}${agenda.length > 12 ? "\nConsulta el resto en el panel." : ""}`
          : "No hay citas vigentes en tu agenda de hoy." } : textos.bienvenidaEquipo(barberia.nombre);
        return await responder(salida) ? "equipo-saludado" : "atencion-humana";
      }
      const ajustes = barberia.ajustesWhatsapp;
      if (mensaje.tipo === "audio") {
        const transcripcion = ajustes?.chatbot && ajustes.transcribirVoz && mensaje.audioId && operacion && await vigente()
          ? await this.d.transcribir?.(clave, operacion, mensaje.audioId, vigente).catch(() => null) : null;
        if (!transcripcion) return await responder({ tipo: "texto", texto: "No pude procesar la nota de voz. ¿Me escribes tu consulta?" })
          ? "conversacion-atendida" : "atencion-humana";
        if (!await vigente()) return "limitada";
        mensaje = { ...mensaje, texto: transcripcion };
        const revisionVoz = await this.d.atencion?.iniciar(clave, barberia, transcripcion);
        if (revisionVoz === null) return "atencion-humana";
        revision = revisionVoz;
      }
      if (this.d.conversar && ajustes?.chatbot) {
        const consulta = normalizarChat(mensaje.texto ?? "");
        if (this.d.tarjetaSellos && /^(?:cuantos (?:sellos|puntos) (?:tengo|llevo)|(?:quiero ver )?mi tarjeta(?: de sellos)?|(?:mis|ver mis) (?:sellos|puntos|premios)|(?:tengo|me queda) (?:algun |un )?premio|sellos)$/.test(consulta)) {
          const tarjeta = await this.d.tarjetaSellos(barberia.id, clave.destinatario);
          const texto = tarjeta ? `Tu tarjeta: ${Math.min(tarjeta.sellos, tarjeta.meta)}/${tarjeta.meta} sellos\n${filaSellos(tarjeta)}\n${detalleSellos(tarjeta)}`
            : "La tarjeta de sellos no está habilitada en esta barbería.";
          const imagen = tarjeta && ajustes.presentacion?.imagenes !== "ninguna"
            ? await this.d.imagenSellos?.(tarjeta, barberia.colorPrimario).catch(() => undefined) : undefined;
          return await responder(imagen ? { tipo: "imagen", cuerpo: texto, imagen } : { tipo: "texto", texto })
            ? "conversacion-atendida" : "atencion-humana";
        }
        if (this.d.ultimasVisitas && memoriaMensajes !== 0 &&
          /^(?:mi ultima visita|cuando fue mi ultima (?:visita|cita)|(?:cual es )?mi (?:barbero|servicio|horario) habitual)$/.test(consulta)) {
          const visitas = await this.d.ultimasVisitas(barberia.id, clave.destinatario);
          return await responder({ tipo: "texto", texto: this.resumirVisitas(visitas, consulta, barberia.zonaHoraria) })
            ? "conversacion-atendida" : "atencion-humana";
        }
        const conversar = this.d.conversar;
        const interactiva = presentacionInteractiva(ajustes);
        if (interactiva && mensaje.botonId === BOTON_MAS_OPCIONES) {
          return await responder(listaMasOpciones(barberia)) ? "conversacion-atendida" : "atencion-humana";
        }
        // Un botón del menú equivale a escribir su comando y lo resuelven las reglas, nunca la IA.
        const comando = mensaje.tipo === "boton" ? comandoDeBoton(mensaje.botonId) : null;
        const claveConversacion = { barberiaId: barberia.id, canal: `meta:${mensaje.phoneNumberId}`, interlocutor: clave.destinatario };
        const ejecutar = () => conversar.ejecutar({
          ...claveConversacion,
          slug: barberia.slug, telefono: clave.destinatario, nombre: mensaje.nombrePerfil,
          texto: comando ?? mensaje.texto ?? "", ajustes, memoriaMensajes, memoriaHoras, recibidoEn: mensaje.recibidoEn, vigente,
          desdeVoz: mensaje.tipo === "audio",
          ...(comando && { motor: "reglas" as const }),
          ...(!comando && mensaje.tipo === "boton" && { botonId: mensaje.botonId }),
          revisionCatalogo: barberia.revisionCatalogo,
          ...(operacion && { cliente: { clave, operacion } }),
        });
        const respuesta = await (this.d.medicion ? this.d.medicion.medir("motor", ejecutar) : ejecutar());
        if (respuesta.silenciar || !await vigente()) {
          await proteccion?.control.registrar(barberia.id, "turno-expirado", proteccion.reloj.ahora()).catch(() => {});
          return "limitada";
        }
        motor = respuesta.motor ?? "reglas";
        modelo = respuesta.modelo;
        if (!this.d.atencion) {
          const actual = await this.d.directorio.porPhoneNumberId(mensaje.phoneNumberId);
          if (actual?.id !== barberia.id || actual.messagingAccountId !== barberia.messagingAccountId || actual.ajustesWhatsapp?.atencionHumana) {
            return "atencion-humana";
          }
        }
        if (respuesta.fallback === "limite" && operacion && proteccion &&
          !await proteccion.control.avisarCupo(clave, operacion, proteccion.reloj.ahora())) return "limitada";
        if (respuesta.abrirWeb) {
          const resultado = await this.invitar(barberia, mensaje, responder);
          if (resultado === "invitacion-enviada" && operacion && proteccion) {
            await conversar.registrarEnvio(claveConversacion, operacion, proteccion.reloj.ahora(), respuesta, memoriaMensajes ?? 10);
          }
          return resultado;
        }
        const imagen = (ajustes.presentacion?.imagenes ?? "todas") === "todas" && respuesta.fichaServicio?.imagenUrl
          ? await this.d.fotoServicio?.(barberia.id, respuesta.fichaServicio.id).catch(() => undefined) : undefined;
        const saliente: MensajeSaliente = interactiva && respuesta.vista === "menu"
          ? tarjetaBienvenida(barberia, mensaje.nombrePerfil)
          : interactiva && respuesta.tocables?.length ? respuestaConOpciones(respuesta.texto, respuesta.tocables, imagen)
          : imagen ? { tipo: "imagen", cuerpo: respuesta.texto, imagen }
          : { tipo: "texto", texto: respuesta.texto };
        if (!await responder(saliente)) return "atencion-humana";
        if (operacion && proteccion) await conversar.registrarEnvio(claveConversacion, operacion, proteccion.reloj.ahora(), respuesta, memoriaMensajes ?? 10);
        return "conversacion-atendida";
      }
      return this.invitar(barberia, mensaje, responder);
    }
    if (intencion.tipo === "cancelar" && barberia.ajustesWhatsapp?.funciones.cancelaciones === false) {
      await responder({ tipo: "texto", texto: "La cancelación por chat está desactivada. Contacta con la barbería." });
      return "cancelacion-desactivada";
    }
    return this.cambiarReserva(barberia, mensaje, intencion.tipo, intencion.reservaId, responder, vigente);
  }

  private resumirVisitas(visitas: Awaited<ReturnType<NonNullable<DependenciasAtender["ultimasVisitas"]>>>, consulta: string, zona: string) {
    const ultima = visitas[0];
    if (!ultima) return "No encontré visitas completadas para este número.";
    if (consulta.includes("ultima")) return `Tu última visita fue el ${fechaLocal(ultima.inicio, zona)}: ${ultima.servicio.nombre} con ${ultima.barbero.nombre}.`;
    const etiquetas = visitas.map((visita) => consulta.includes("barbero") ? visita.barbero.nombre
      : consulta.includes("servicio") ? visita.servicio.nombre
      : minutoLocal(visita.inicio, zona) < 720 ? "por la mañana" : minutoLocal(visita.inicio, zona) < 1080 ? "por la tarde" : "por la noche");
    const frecuencias = new Map<string, number>();
    for (const etiqueta of etiquetas) frecuencias.set(etiqueta, (frecuencias.get(etiqueta) ?? 0) + 1);
    const [habitual, veces] = [...frecuencias].sort((a, b) => b[1] - a[1])[0]!;
    return veces > 1 ? `En tus visitas recientes, lo más frecuente fue: ${habitual}.` : "Todavía no veo una preferencia repetida en tus visitas.";
  }

  private async invitar(barberia: BarberiaMensajeria, mensaje: MensajeEntrante, responder: ResponderChat): Promise<ResultadoAtencion> {
    const url = await this.urlInvitacion(barberia, mensaje);
    const imagen = presentacionInteractiva(barberia.ajustesWhatsapp) ? fotoLocal(barberia) : undefined;
    return await responder(textos.invitacionReserva({ nombreBarberia: barberia.nombre, nombreCliente: mensaje.nombrePerfil, url, imagen }))
      ? "invitacion-enviada" : "atencion-humana";
  }

  /** El barbero o el dueño tocó «Confirmar cita» o «Cancelar cita» en su aviso. */
  private async accionEquipo(barberia: BarberiaMensajeria, mensaje: MensajeEntrante,
    { accion, reservaId }: { accion: "confirmar" | "cancelar"; reservaId: string }, responder: ResponderChat,
    vigente: () => Promise<boolean>): Promise<ResultadoAtencion> {
    const reserva = await this.d.reservas.obtener(barberia.id, reservaId);
    if (!reserva) {
      await responder({ tipo: "texto", texto: "No encontré esa cita." });
      return "reserva-no-encontrada";
    }
    const aviso = armarAviso(barberia, reserva);
    // Solo quien recibe el aviso de esa cita: su barbero o el dueño. El teléfono lo garantiza WhatsApp.
    const contacto = (await this.d.directorio.contactosEquipo(barberia.id, reserva.barberoId)).find((c) => c.telefono === mensaje.telefono);
    if (!contacto) {
      await responder(textos.respuestaAccionEquipo(accion, aviso, "sin-permiso"));
      return "accion-equipo";
    }
    try {
      if (!await vigente()) return "limitada";
      await this.d.equipo!.cambiar(barberia.id, reservaId, accion, { rol: contacto.rol });
    } catch (error) {
      if (!(error instanceof ErrorReglaNegocio)) throw error;
      await responder(textos.respuestaAccionEquipo(accion, aviso, "no-modificable"));
      return "reserva-no-modificable";
    }
    await responder(textos.respuestaAccionEquipo(accion, aviso, "hecho"));
    // Si el cliente escribió en las últimas 24 h, se le cuenta que la barbería confirmó (la cancelación ya se le avisa aparte).
    if (accion === "confirmar" && reserva.estado === "PENDIENTE") {
      const ultimo = await this.d.registro.ultimoEntrante(barberia.id, reserva.telefono, numeroParaVentana(barberia));
      if (dentroDeVentana(ultimo, this.d.proteccion?.reloj.ahora() ?? new Date())) {
        await this.d.enviador.enviar(barberia, reserva.telefono, textos.citaConfirmadaPorBarberia(aviso)).catch(() => {});
      }
    }
    return "accion-equipo";
  }

  private async cambiarReserva(
    barberia: BarberiaMensajeria,
    mensaje: MensajeEntrante,
    accion: "confirmar" | "cancelar",
    reservaId: string,
    responder: ResponderChat,
    vigente: () => Promise<boolean>,
  ): Promise<ResultadoAtencion> {
    const reserva = await this.d.reservas.obtener(barberia.id, reservaId);
    // Solo el dueño de la reserva puede cambiarla: el teléfono lo garantiza WhatsApp.
    if (!reserva || reserva.telefono !== mensaje.telefono) {
      await responder(textos.reservaNoEncontrada());
      return "reserva-no-encontrada";
    }

    try {
      if (!await vigente()) return "limitada";
      if (accion === "confirmar") await this.d.reservas.confirmar(barberia.id, reservaId);
      else await this.d.reservas.cancelar(barberia.id, reservaId);
    } catch (error) {
      if (!(error instanceof ErrorReglaNegocio)) throw error;
      await responder(textos.reservaNoModificable());
      return "reserva-no-modificable";
    }

    if (accion === "confirmar") {
      await responder(textos.reservaConfirmada(armarAviso(barberia, reserva)));
      return "confirmada";
    }
    if (barberia.ajustesWhatsapp?.chatbot && barberia.ajustesWhatsapp?.reservarEnChat !== false) {
      await responder({ tipo: "texto", texto: "Tu cita fue cancelada. Si quieres otra hora, dime cuándo te queda bien." });
      return "cancelada";
    }
    const url = await this.urlInvitacion(barberia, { ...mensaje, nombrePerfil: reserva.nombreCliente ?? mensaje.nombrePerfil });
    await responder(textos.reservaCancelada({ url }));
    return "cancelada";
  }

  private async urlInvitacion(barberia: BarberiaMensajeria, mensaje: Pick<MensajeEntrante, "telefono" | "nombrePerfil">) {
    const token = await this.d.firmador.firmarInvitacion({
      barberiaId: barberia.id,
      telefono: mensaje.telefono,
      nombre: mensaje.nombrePerfil,
    });
    return enlaceReserva(this.d.config.urlFrontend, barberia.slug, token);
  }
}
