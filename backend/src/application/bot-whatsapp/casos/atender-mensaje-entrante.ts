import { BOTON_BAJA_REDES, type RecordatorioRedes } from "./recordatorio-redes.js";
import type { FirmadorEnlaces } from "../../compartido/puertos/firmador-enlaces.js";
import { ErrorReglaNegocio, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { AdelantoPendiente } from "../../reservas/casos/cambiar-estado-reserva.js";
import { PEDIR_PAGOS_PENDIENTES, type AdelantosChat } from "./adelantos-chat.js";
import type { CitaRapidaChat } from "./cita-rapida-chat.js";
import { botonEquipo, interpretarMensaje, type AccionBotonEquipo } from "../mensajes/interpretar-mensaje.js";
import { idBotonBloqueo, idBotonCitasEquipo, idBotonDiaLibre, idBotonPedirLibre, idBotonPasar, idBotonReubicar, idBotonSoloAdmin, leerBloqueo, leerBotonPasar, leerBotonBloqueo, leerBotonDiaLibre, leerBotonReubicar, leerBotonSoloAdmin, leerDiaLibre,
  type MotivoDiaLibre,   idBotonConsultaEquipo, leerBotonConsultaEquipo, leerPedidoEquipo, type PedidoEquipo } from "../../../domain/guion-bot/bloqueo-chat.js";
import { normalizarFrase } from "../../../domain/guion-bot/guion.js";
import { diaSemana, etiquetaHora, fechaLocal, instanteDesdeHoraLocal, minutoLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import { diaFicha, estadoHorario, listaPagos, NOMBRE_DIA, promocionesVigentes, tramoDe } from "../../../domain/guion-bot/ficha-bot.js";
import type { AccionesAgendaEquipo, AgendaEquipo } from "../puertos/agenda-equipo.js";
import type { EquipoGuion } from "./equipo-guion.js";
import { ResponderGuion } from "./responder-guion.js";
import { dentroDeVentana } from "../mensajes/ventana-conversacion.js";
import type { AccionesEquipo } from "../puertos/acciones-equipo.js";
import { numeroParaVentana } from "../puertos/directorio-barberias.js";
import { BOTON_MAS_OPCIONES, comandoDeBoton, fotoLocal, listaMasOpciones, listaMasOpcionesGuion, presentacionInteractiva, respuestaConOpciones, bienvenidaWebPrimero } from "../mensajes/presentacion.js";
import * as textos from "../mensajes/textos.js";
import type { MensajeEntrante } from "../mensajes/mensaje-entrante.js";
import type { ConfigMensajeria } from "../puertos/config-mensajeria.js";
import type { BarberiaMensajeria, DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import { armarAviso, enlaceReserva } from "./armar-aviso.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";
import type { ConversarWhatsapp } from "./conversar-whatsapp.js";
import { solicitaPersona, type AtencionWhatsapp } from "./atencion-whatsapp.js";
import { comoTexto, type ImagenAlmacen, type MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import type { ClaveAtencion } from "../puertos/atencion-whatsapp.js";
import { EDAD_MAX_EVENTO_CHAT_MS, type ProteccionChatWhatsapp } from "../puertos/proteccion-chat-whatsapp.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import { esAgradecimiento, normalizarChat, redactarCredenciales } from "../mensajes/lenguaje-conversacion.js";
import type { MedicionChat } from "../puertos/medicion-chat.js";
import type { ResultadoInterpretacion } from "../puertos/interpretador-conversacion.js";
import { detalleSellos, filaSellos } from "../mensajes/textos-sellos.js";
import type { DibujarTarjetaSellos } from "../../fidelidad/puertos/imagen-tarjeta-sellos.js";
import type { TarjetaSellosDto } from "../../fidelidad/dto/tarjeta-sellos.dto.js";
import type { AlmacenArchivos } from "../../compartido/puertos/almacen-archivos.js";
import type { OptimizadorImagenes } from "../../barberos/puertos/optimizador-imagenes.js";
import type { DatosGuion } from "../puertos/datos-guion.js";
import type { CanalWhatsapp } from "../puertos/canal-whatsapp.js";
import type { RespuestaConversacion } from "../puertos/conversaciones-whatsapp.js";
import type { AvisosGuion } from "./avisos-guion.js";
import type { ReubicarCitas } from "./reubicar-citas.js";
import type { TraspasarCitas } from "./traspasar-citas.js";
import { leerBotonReubicacion, leerBotonTraspaso } from "../../../domain/reservas/reubicacion.js";
import type { PreseleccionReserva } from "./responder-guion.js";
import type { ConsultasEquipo } from "./consultas-equipo.js";

type ResponderChat = (mensaje: MensajeSaliente) => Promise<boolean>;
type CitaAgendaChat = { inicio: Date; servicio: string; barbero: string; cliente?: string | null };
export type ResultadoNotaVoz = { texto: string } | { fallo: "no-disponible" | "cupo" | "no-entendida" };

export type ResultadoAtencion =
  | "barberia-desconocida"
  | "duplicado"
  | "limitada"
  | "atencion-humana"
  | "invitacion-enviada"
  | "equipo-saludado"
  | "conversacion-atendida"
  | "conversacion-cerrada"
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
  imagenSellos?: DibujarTarjetaSellos;
  ultimasVisitas?: (barberiaId: string, telefono: string) => Promise<{ inicio: Date; servicio: { nombre: string }; barbero: { nombre: string } }[]>;
  /** Citas vigentes: por defecto las propias. El dueño puede elegir barbero o pedir toda la barbería con null. */
  agendaEquipo?: (barberia: BarberiaMensajeria, telefono: string, fecha?: string, barberoId?: string | null) =>
    Promise<CitaAgendaChat[] | null>;
  /** Horas libres («HH:MM») de un barbero en un día, con su servicio más corto. */
  horasLibres?: (barberia: BarberiaMensajeria, barberoId: string, fecha: string) => Promise<string[]>;
  /** Día libre con citas: avisa a los clientes y les propone otro barbero; también recibe sus respuestas. */
  reubicar?: Pick<ReubicarCitas, "proponer" | "responder">;
  /** El barbero que no viene elige a otro barbero para sus citas, y ese barbero acepta o no. */
  traspasar?: Pick<TraspasarCitas, "elegir" | "solicitar" | "responder" | "pendiente">;
  /** Adelanto con QR: el comprobante del cliente va al dueño, que lo verifica con un botón. */
  adelantos?: Pick<AdelantosChat, "recibirFoto" | "accionDueno" | "pendientes" | "cobroDeReserva">;
  transcribir?: (clave: ClaveAtencion, operacion: string, audioId: string, vigente: () => Promise<boolean>) => Promise<ResultadoNotaVoz>;
  /** Confirmar o cancelar desde el aviso al barbero y al dueño. */
  equipo?: AccionesEquipo;
  /** «Registra un corte de 30 Bs de Diego»: el dueño anota a un cliente que llegó sin cita. */
  citaRapida?: Pick<CitaRapidaChat, "atender">;
  /** Lo que el bot no entiende se le pregunta al dueño, y su respuesta llega al cliente. */
  consultas?: Pick<ConsultasEquipo, "abrir" | "delEquipo">;
  /** «No recibir más» del recordatorio mensual de redes. */
  redes?: Pick<RecordatorioRedes, "darDeBaja">;
  /** Acciones del guion general: avisos al equipo y foto de referencia. */
  guion?: {
    avisos: AvisosGuion;
    datos: DatosGuion;
    fotos?: { canal: Pick<CanalWhatsapp, "descargar">; archivos: AlmacenArchivos; optimizador: OptimizadorImagenes };
    /** El barbero responde «¿llegó?» y bloquea horarios desde WhatsApp. */
    agenda?: { consultas: AgendaEquipo; acciones: AccionesAgendaEquipo; equipo: EquipoGuion };
  };
}

const SALUDO_EQUIPO = /^(?:hola+|holi|buenas?|buen(?:os|as)? (?:dias?|tardes|noches)|hey|que tal|menu|ayuda|inicio)\b/;
const esSaludoEquipo = (normalizado: string) => !normalizado || SALUDO_EQUIPO.test(normalizado);
const RESPUESTAS_EQUIPO = /^(?:(si|si acepto|acepto|confirmo|dale|de acuerdo|si las tomo|las tomo|si cerrar|si cierra(?: mi agenda)?)|(no|no puedo|no acepto|rechazo|no las tomo|no cierres|no cierres mi agenda|no si voy))$/;

/** Meta rechazó el formato del mensaje (400): se puede reintentar como texto. Un 401 o un 429 no se reintentan. */
function rechazadoPorMeta(error: unknown): boolean {
  return error instanceof Error && "estadoHttp" in error && typeof error.estadoHttp === "number" && error.estadoHttp === 400;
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
            : admision.motivo === "frecuencia" ? "Recibí varios mensajes seguidos. Espera un minuto y vuelve a enviarme tu consulta en un solo mensaje."
              : "Estoy atendiendo otro mensaje. Intenta de nuevo en un momento.";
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
    // Con el guion, «hablar con alguien» recibe respuesta antes de pasar a la bandeja.
    const conGuion = !!this.d.guion && !!this.d.conversar && !!barberia.ajustesWhatsapp?.chatbot;
    let revisionInicial = await this.d.atencion?.iniciar(clave, barberia, mensaje.texto ?? "", !conGuion);
    if (revisionInicial === null) {
      // El cliente que pidió una persona y vuelve a escribir no queda en silencio: se le avisa una vez y puede volver al asistente.
      const espera = await this.d.atencion?.enEspera(clave, barberia, mensaje.texto ?? "").catch(() => null);
      if (espera === "avisar") {
        await this.d.enviador.enviar(barberia, clave.destinatario, { tipo: "texto",
          texto: `Ya le avisé al equipo de *${barberia.nombre}* y te escribirán por aquí. Si prefieres seguir con el asistente, escribe *menú*.` }).catch(() => false);
      }
      if (espera !== "volver") return "atencion-humana";
      revisionInicial = await this.d.atencion?.iniciar(clave, barberia, "", false);
      if (revisionInicial === null) return "atencion-humana";
    }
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
        // Texto escrito o nota de voz reciben la misma presentación (foto, botones, enlace). Si WhatsApp rechaza
        // el formato del mensaje interactivo (400), se reintenta una vez como texto para que el cliente no quede sin respuesta.
        return this.d.enviador.enviar(barberia, clave.destinatario, saliente).catch(async (error: unknown) => {
          const plano = comoTexto(saliente);
          if (plano === saliente || !rechazadoPorMeta(error) || !await vigente()) throw error;
          return this.d.enviador.enviar(barberia, clave.destinatario, plano);
        });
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
    if (deEquipo && (deEquipo.accion === "llego" || deEquipo.accion === "novino")) {
      return this.llegada(barberia, mensaje, deEquipo.accion, deEquipo.reservaId, responder);
    }
    if (deEquipo) return this.accionEquipo(barberia, mensaje, deEquipo as { accion: "confirmar" | "cancelar"; reservaId: string }, responder, vigente);
    // El dueño verifica un adelanto: «Pago recibido» o «No llegó» en el comprobante.
    const pagoRevisado = this.d.adelantos && mensaje.botonId?.startsWith("ad:") ? await this.d.adelantos.accionDueno(barberia, mensaje) : null;
    if (pagoRevisado) return await responder(pagoRevisado) ? "accion-equipo" : "atencion-humana";
    // El dueño responde una consulta: tocando un botón del aviso o citándolo.
    if (this.d.consultas && (mensaje.citaId || mensaje.botonId?.startsWith("cq:"))
      && await this.d.consultas.delEquipo(barberia, mensaje, responder)) return "accion-equipo";

    // «No recibir más» en el recordatorio de redes: se anota siempre, aunque el chatbot esté apagado.
    if (this.d.redes && mensaje.botonId === BOTON_BAJA_REDES) {
      return await responder(await this.d.redes.darDeBaja(barberia, mensaje.telefono)) ? "conversacion-atendida" : "atencion-humana";
    }

    const intencion = interpretarMensaje(mensaje);
    if (intencion.tipo === "reservar") {
      const ajustes = barberia.ajustesWhatsapp;
      const esEquipo = await this.d.directorio.esDelEquipo(barberia.id, mensaje.telefono);
      if (mensaje.tipo === "audio") {
        if (!await vigente()) return "limitada";
        const habilitada = !!ajustes?.chatbot && ajustes.transcribirVoz && !!operacion && !!this.d.transcribir;
        if (!mensaje.audioId) this.d.medicion?.consultaIa?.("groq", "", undefined, "voz-sin-id-de-media");
        const resultado: ResultadoNotaVoz = !habilitada ? { fallo: "no-disponible" } : !mensaje.audioId ? { fallo: "no-entendida" }
          : await this.d.transcribir!(clave, operacion!, mensaje.audioId, vigente).catch(() => {
            this.d.medicion?.consultaIa?.("groq", "", undefined, "voz-error-interno");
            return { fallo: "no-disponible" as const };
          });
        if (!await vigente()) return "limitada";
        if ("fallo" in resultado) {
          const ayuda = esEquipo ? " Puedes escribirme o usar el botón de la solicitud." : " ¿Me escribes tu consulta?";
          const texto = resultado.fallo === "cupo" ? `Se alcanzó el límite de audios por ahora.${ayuda}`
            : resultado.fallo === "no-disponible" ? `Por ahora no puedo escuchar notas de voz.${ayuda}`
              : "No pude entender la nota de voz. Puedes repetirla, de hasta un minuto, o escribir tu consulta.";
          const saliente: MensajeSaliente = !esEquipo && presentacionInteractiva(ajustes) && ajustes?.chatbot
            ? { tipo: "botones", cuerpo: texto, botones: [
              ...(ajustes.funciones.horarios ? [{ id: "m:horarios", titulo: "Ver horarios libres" }] : []),
              { id: "m:citas", titulo: "Mis citas" },
              ...(ajustes.funciones.cancelaciones ? [{ id: "m:cancelar", titulo: "Cancelar una cita" }] : []),
            ] } : { tipo: "texto", texto };
          if (!await responder(saliente)) return "atencion-humana";
          return esEquipo ? "equipo-saludado" : "conversacion-atendida";
        }
        mensaje = { ...mensaje, texto: resultado.texto, noTexto: undefined };
        if (!esEquipo) {
          const revisionVoz = await this.d.atencion?.iniciar(clave, barberia, resultado.texto, !conGuion);
          if (revisionVoz === null) return "atencion-humana";
          revision = revisionVoz;
        }
      }
      if (esEquipo) {
        await proteccion?.control.registrar(barberia.id, "reglas:numero-equipo", proteccion.reloj.ahora()).catch(() => {});
        if (this.d.adelantos && !mensaje.botonId && PEDIR_PAGOS_PENDIENTES.test(normalizarChat(mensaje.texto ?? ""))) {
          for (const saliente of await this.d.adelantos.pendientes(barberia, mensaje.telefono)) if (!await responder(saliente)) return "atencion-humana";
          return "accion-equipo";
        }
        if (this.d.citaRapida) {
          const rapida = await this.d.citaRapida.atender(barberia, mensaje, clave, proteccion?.reloj.ahora() ?? new Date());
          if (rapida) {
            if (!await vigente()) return "limitada";
            return await responder(rapida) ? "accion-equipo" : "atencion-humana";
          }
        }
        const bloqueo = await this.bloqueoEquipo(barberia, mensaje, clave, responder, vigente);
        if (bloqueo) return bloqueo;
        return await this.asistenteEquipo(barberia, mensaje, responder) ? "equipo-saludado" : "atencion-humana";
      }
      // El cliente responde al cambio de barbero (su barbero no puede atenderlo): solo con sus botones.
      const reubicacion = this.d.reubicar ? leerBotonReubicacion(mensaje.botonId) : null;
      if (reubicacion) {
        return await responder(await this.d.reubicar!.responder(barberia, mensaje.telefono, reubicacion))
          ? "conversacion-atendida" : "atencion-humana";
      }
      // Una foto con un adelanto abierto es el comprobante: se guarda y se le pasa al dueño.
      const comprobante = this.d.adelantos && mensaje.noTexto === "imagen" ? await this.d.adelantos.recibirFoto(barberia, mensaje) : null;
      if (comprobante) return await responder(comprobante) ? "conversacion-atendida" : "atencion-humana";
      if (this.d.conversar && ajustes?.chatbot) {
        const consulta = normalizarChat(mensaje.texto ?? "");
        if (this.d.tarjetaSellos && /^(?:cuantos (?:sellos|puntos) (?:tengo|llevo)|(?:quiero ver )?mi tarjeta(?: de sellos)?|(?:mis|ver mis) (?:sellos|puntos|premios)|(?:tengo|me queda) (?:algun |un )?premio|sellos)$/.test(consulta)) {
          const tarjeta = await this.d.tarjetaSellos(barberia.id, clave.destinatario);
          const texto = tarjeta ? `Tu tarjeta: ${Math.min(tarjeta.sellos, tarjeta.meta)}/${tarjeta.meta} sellos\n${filaSellos(tarjeta)}\n${detalleSellos(tarjeta)}`
            : "La tarjeta de sellos no está habilitada en esta barbería.";
          const imagen = tarjeta && ajustes.presentacion?.imagenes !== "ninguna"
            ? await this.d.imagenSellos?.({ barberia: barberia.nombre, sellos: tarjeta.sellos, meta: tarjeta.meta, premio: tarjeta.premio,
              premioListo: tarjeta.premioListo }).catch(() => undefined) : undefined;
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
          return await responder(await this.masOpciones(barberia)) ? "conversacion-atendida" : "atencion-humana";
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
          ...(mensaje.noTexto && { noTexto: mensaje.noTexto }),
          enlaceReserva: (pre?: PreseleccionReserva) => this.urlInvitacion(barberia, mensaje, pre),
          enlaceComoLlegar: `${this.d.config.urlFrontend.replace(/\/+$/, "")}/${barberia.slug}/como-llegar`,
          colorPrimario: barberia.colorPrimario,
        });
        const respuesta = await (this.d.medicion ? this.d.medicion.medir("motor", ejecutar) : ejecutar());
        if (respuesta.despedida) return "conversacion-cerrada";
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
        if (respuesta.guion) {
          const resultado = await this.responderGuion(barberia, mensaje, clave, respuesta, responder, interactiva);
          if (operacion && proteccion) await conversar.registrarEnvio(claveConversacion, operacion, proteccion.reloj.ahora(), respuesta, memoriaMensajes ?? 10);
          return resultado;
        }
        const pidioPersona = conGuion && !!mensaje.texto && solicitaPersona(mensaje.texto);
        if (respuesta.abrirWeb) {
          const resultado = await this.invitar(barberia, mensaje, responder, respuesta.web);
          // Debajo del botón de la web (que no admite más botones), opciones para seguir en el chat.
          if (resultado === "invitacion-enviada" && interactiva && respuesta.web?.cuerpo) {
            await responder({ tipo: "botones", cuerpo: "¿Prefieres otro día u otro barbero? Escríbeme o mándame un audio, o toca una opción.",
              botones: [
                ...(ajustes.funciones.servicios !== false ? [{ id: "m:servicios", titulo: "Servicios y precios" }] : []),
                ...(conGuion ? [{ id: "g:persona", titulo: "Hablar con alguien" }] : []),
                { id: BOTON_MAS_OPCIONES, titulo: "Más opciones" },
              ] }).catch(() => false);
          }
          if (resultado === "invitacion-enviada" && operacion && proteccion) {
            await conversar.registrarEnvio(claveConversacion, operacion, proteccion.reloj.ahora(), respuesta, memoriaMensajes ?? 10);
          }
          return resultado;
        }
        // Nadie entendió: se le pregunta al dueño y el cliente sabe que su respuesta llegará por aquí.
        if (respuesta.consultable && this.d.consultas && await this.d.consultas.abrir(barberia,
          { telefono: clave.destinatario, nombre: mensaje.nombrePerfil }, respuesta.consultable).catch(() => false)) {
          const nombre = mensaje.nombrePerfil?.trim().split(/\s+/)[0];
          const texto = `Buena pregunta${nombre ? `, ${nombre}` : ""}. Lo consulto con el equipo de *${barberia.nombre}* y te respondo aquí mismo en unos minutos.`;
          const saliente: MensajeSaliente = interactiva
            ? { tipo: "botones", cuerpo: texto, pie: "Mientras tanto puedes seguir viendo:",
              botones: [{ id: "m:servicios", titulo: "Servicios y precios" }, { id: "m:horarios", titulo: "Horarios libres" }] }
            : { tipo: "texto", texto };
          if (!await responder(saliente)) return "atencion-humana";
          if (operacion && proteccion) await conversar.registrarEnvio(claveConversacion, operacion, proteccion.reloj.ahora(), respuesta, memoriaMensajes ?? 10);
          return "conversacion-atendida";
        }
        const imagen = (ajustes.presentacion?.imagenes ?? "todas") === "todas" && respuesta.fichaServicio?.imagenUrl
          ? await this.d.fotoServicio?.(barberia.id, respuesta.fichaServicio.id).catch(() => undefined) : undefined;
        // Web primero: el saludo lleva arriba el enlace a la agenda y debajo las opciones para conversar.
        if (interactiva && respuesta.vista === "menu") {
          const url = await this.urlInvitacion(barberia, mensaje);
          const [enlace, opciones] = bienvenidaWebPrimero(barberia, mensaje.nombrePerfil, url,
            respuesta.redaccionIa ? respuesta.texto : undefined);
          if (!await responder(enlace) || !await responder(opciones)) return "atencion-humana";
          if (operacion && proteccion) await conversar.registrarEnvio(claveConversacion, operacion, proteccion.reloj.ahora(), respuesta, memoriaMensajes ?? 10);
          return "conversacion-atendida";
        }
        const saliente: MensajeSaliente = interactiva && respuesta.tocables?.length ? respuestaConOpciones(respuesta.texto, respuesta.tocables, imagen)
          : imagen ? { tipo: "imagen", cuerpo: respuesta.texto, imagen }
          : { tipo: "texto", texto: respuesta.texto };
        if (!await responder(saliente)) return "atencion-humana";
        if (operacion && proteccion) await conversar.registrarEnvio(claveConversacion, operacion, proteccion.reloj.ahora(), respuesta, memoriaMensajes ?? 10);
        // El superadmin apagó la situación «hablar con alguien»: igual se respeta el pedido.
        if (pidioPersona) await this.d.atencion?.pedir(clave);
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

  private async masOpciones(barberia: BarberiaMensajeria): Promise<MensajeSaliente> {
    const g = this.d.guion;
    if (!g) return listaMasOpciones(barberia);
    const { ficha, barberos, sellos } = await g.datos.contexto(barberia.id);
    const ahora = this.d.proteccion?.reloj.ahora() ?? new Date();
    const h = estadoHorario(ficha, ahora, barberia.zonaHoraria);
    const horarioHoy = h.abiertoAhora ? `Abierto hoy hasta las ${h.tramoHoy!.cierra}` : h.proxima ? `Abrimos ${h.proxima.esHoy ? "hoy" : h.proxima.esManana ? "mañana" : `el ${h.proxima.dia}`} a las ${h.proxima.abre}` : null;
    const pagos = ficha.pagos && listaPagos(ficha.pagos).length ? listaPagos(ficha.pagos).join(", ") : null;
    return listaMasOpcionesGuion(barberia, { horarioHoy, pagos, barberos, promociones: promocionesVigentes(ficha, h.hoy).length > 0, sellos });
  }

  /** Envía la respuesta del guion y hace lo que pide: pasar a una persona, avisar al dueño o al barbero, guardar la foto. */
  private async responderGuion(barberia: BarberiaMensajeria, mensaje: MensajeEntrante, clave: ClaveAtencion, respuesta: RespuestaConversacion,
    responder: ResponderChat, interactiva: boolean): Promise<ResultadoAtencion> {
    const g = respuesta.guion!;
    let saliente = g.mensaje;
    if (g.accion === "guardar-foto" && g.reservaId && !await this.guardarFoto(barberia, mensaje, g.reservaId).catch(() => false)) {
      saliente = { tipo: "texto", texto: "Recibí tu foto, pero no pude guardarla. Muéstrasela a tu barbero cuando llegues." };
    }
    const enviada = saliente ? await responder(interactiva ? saliente : comoTexto(saliente)) : true;
    const cliente = { nombre: mensaje.nombrePerfil, telefono: clave.destinatario };
    const avisos = this.d.guion?.avisos;
    try {
      if (g.accion === "persona") await this.d.atencion?.pedirPersona(clave);
      if (g.accion === "queja" || g.accion === "silencio") await this.d.atencion?.pedir(clave);
      if (g.accion === "avisar") await this.d.atencion?.avisar(clave);
      if (g.accion === "persona") await avisos?.persona(barberia, cliente);
      if (g.accion === "queja") await avisos?.queja(barberia, cliente, mensaje.texto ?? "");
      if (g.accion === "silencio") await avisos?.insultos(barberia, cliente);
      if (g.accion === "tarde" && g.reservaId) {
        const reserva = await this.d.reservas.obtener(barberia.id, g.reservaId);
        if (reserva && reserva.telefono === clave.destinatario) await avisos?.tarde(barberia, reserva, null);
      }
    } catch {
      // El cliente ya recibió su respuesta; un aviso que falla no la deshace.
    }
    return enviada ? "conversacion-atendida" : "atencion-humana";
  }

  /** Descarga la foto que mandó el cliente y la guarda en su cita. */
  private async guardarFoto(barberia: BarberiaMensajeria, mensaje: MensajeEntrante, reservaId: string): Promise<boolean> {
    const fotos = this.d.guion?.fotos;
    if (!fotos?.canal.descargar || !mensaje.mediaId || !barberia.phoneNumberId) return false;
    const reserva = await this.d.reservas.obtener(barberia.id, reservaId);
    if (!reserva || reserva.telefono !== mensaje.telefono) return false;
    const foto = await fotos.canal.descargar(barberia.phoneNumberId, mensaje.mediaId, barberia.id);
    if (!foto) return false;
    const imagen = await fotos.optimizador.optimizar(foto.datos, { anchoMax: 1200, altoMax: 1600 });
    const clave = `barberias/${barberia.id}/referencias/${reservaId}-${Date.now().toString(36)}.${imagen.extension}`;
    await fotos.archivos.guardar(clave, imagen.datos);
    await this.d.guion!.datos.guardarFotoReferencia(barberia.id, reservaId, clave);
    return true;
  }

  private async invitar(barberia: BarberiaMensajeria, mensaje: MensajeEntrante, responder: ResponderChat,
    web?: RespuestaConversacion["web"]): Promise<ResultadoAtencion> {
    const url = await this.urlInvitacion(barberia, mensaje, web);
    const imagen = presentacionInteractiva(barberia.ajustesWhatsapp) ? fotoLocal(barberia) : undefined;
    const invitacion = textos.invitacionReserva({ nombreBarberia: barberia.nombre, nombreCliente: mensaje.nombrePerfil, url, imagen,
      ...(web?.cuerpo && { cuerpo: web.cuerpo }), ...(web?.boton && { textoBoton: web.boton }) });
    return await responder(barberia.ajustesWhatsapp?.presentacion?.interactivos === false ? comoTexto(invitacion) : invitacion)
      ? "invitacion-enviada" : "atencion-humana";
  }

  /** El barbero o el dueño respondió al «¿Llegó?» de una cita. */
  private async llegada(barberia: BarberiaMensajeria, mensaje: MensajeEntrante, accion: Extract<AccionBotonEquipo, "llego" | "novino">,
    reservaId: string, responder: ResponderChat): Promise<ResultadoAtencion> {
    const agenda = this.d.guion?.agenda;
    const reserva = await this.d.reservas.obtener(barberia.id, reservaId);
    if (!agenda || !reserva) {
      await responder({ tipo: "texto", texto: "No encontré esa cita." });
      return "reserva-no-encontrada";
    }
    const contacto = (await this.d.directorio.contactosEquipo(barberia.id, reserva.barberoId)).find((c) => c.telefono === mensaje.telefono);
    if (!contacto) {
      await responder({ tipo: "texto", texto: "Esa cita no es tuya; revísala en el panel." });
      return "accion-equipo";
    }
    try {
      if (accion === "llego") await agenda.acciones.llego(barberia.id, reservaId);
      else await agenda.acciones.noAsistio(barberia.id, reservaId);
    } catch (error) {
      if (!(error instanceof ErrorReglaNegocio)) throw error;
      await responder({ tipo: "texto", texto: "Esa cita ya no se puede marcar. Revísala en el panel." });
      return "reserva-no-modificable";
    }
    await responder({ tipo: "texto", texto: await agenda.equipo.respuestaLlegada(accion === "llego" ? "llego" : "no_vino") });
    return "accion-equipo";
  }

  /** «bloquea mi tarde»: el barbero confirma con un botón y el bot crea el bloqueo y avisa a sus clientes de ese rango. */
  private async bloqueoEquipo(barberia: BarberiaMensajeria, mensaje: MensajeEntrante, clave: ClaveAtencion,
    responder: ResponderChat, vigente: () => Promise<boolean>): Promise<ResultadoAtencion | null> {
    const g = this.d.guion;
    if (!g?.agenda) return null;
    const barbero = await g.agenda.consultas.barberoPorTelefono(barberia.id, mensaje.telefono);
    if (!barbero) return null;
    const ahora = this.d.proteccion?.reloj.ahora() ?? new Date();
    const hoy = fechaLocal(ahora, barberia.zonaHoraria);
    const contenido = await g.datos.publicado();
    const guion = new ResponderGuion();
    const texto = mensaje.texto ?? "";
    const frase = normalizarFrase(texto);
    const respuesta = !mensaje.botonId && !/[¿?]/.test(texto) && RESPUESTAS_EQUIPO.exec(frase);
    if (!mensaje.botonId && this.d.traspasar && /^(?:ver (?:la )?solicitud|(?:mis )?solicitudes pendientes|que citas me quieren pasar)$/.test(frase)) {
      const solicitud = await this.d.traspasar.pendiente(barberia, barbero.id);
      await responder(solicitud ?? { tipo: "texto", texto: "No tienes una solicitud vigente para tomar citas." });
      return "accion-equipo";
    }
    if (respuesta) {
      const acepta = !!respuesta[1];
      // Meta redondea el timestamp a segundos. Nunca se toma una pregunta enviada después de la respuesta.
      const hasta = new Date(Math.min(+ahora, +mensaje.recibidoEn + 999));
      const ids = await this.d.registro.botonesEnviados?.(clave, new Date(+ahora - (mensaje.citaId ? 60 : 10) * 60_000), hasta, mensaje.citaId) ?? [];
      const cierre = !mensaje.citaId && ids.map(leerBotonDiaLibre).find((fecha) => fecha !== null);
      const traspaso = ids.map(leerBotonTraspaso).find((t) => t?.acepta);
      const hablaDeCierre = /\b(cierr\w*|agenda)\b/.test(respuesta[0]);
      const hablaDeTraspaso = /\b(tomo|puedo)\b/.test(respuesta[0]);
      if (!await vigente()) return "limitada";
      if (traspaso && this.d.traspasar && !hablaDeCierre) {
        await responder(await this.d.traspasar.responder(barberia, barbero, traspaso.traspasoId, acepta));
      } else if (cierre && !hablaDeTraspaso) {
        if (acepta) return this.diaLibre(barberia, barbero, cierre, true, hoy, ahora, responder);
        await responder({ tipo: "texto", texto: "Listo, no cerré tu agenda." });
      } else {
        const pendiente = await this.d.traspasar?.pendiente(barberia, barbero.id);
        await responder(pendiente ?? { tipo: "texto", texto: "¿A qué solicitud te refieres? Usa el botón de la solicitud o vuelve a pedirme lo que necesitas." });
      }
      return "accion-equipo";
    }
    if (mensaje.botonId === "eq-bloquear-no" || mensaje.botonId === "eq-libre-no") {
      await responder({ tipo: "texto", texto: "Listo, no bloqueé nada." });
      return "accion-equipo";
    }
    const pideLibre = mensaje.botonId === idBotonPedirLibre ? sumarDias(hoy, 1) : null;
    const libre = leerBotonDiaLibre(mensaje.botonId) ?? pideLibre
      ?? (mensaje.texto && !mensaje.botonId ? leerDiaLibre(normalizarFrase(mensaje.texto), hoy, diaSemana(hoy)) : null);
    if (libre) return this.diaLibre(barberia, barbero, libre, !!mensaje.botonId && !pideLibre, hoy, ahora, responder);
    const reubicar = leerBotonReubicar(mensaje.botonId);
    if (reubicar) return this.reubicar(barberia, barbero, reubicar.fecha, reubicar.motivo, hoy, responder);
    const traspaso = this.d.traspasar && leerBotonTraspaso(mensaje.botonId);
    if (traspaso) {
      await responder(await this.d.traspasar!.responder(barberia, barbero, traspaso.traspasoId, traspaso.acepta));
      return "accion-equipo";
    }
    const pasar = leerBotonPasar(mensaje.botonId);
    if (pasar) return this.pasar(barberia, barbero, pasar, hoy, responder);
    const soloAdmin = leerBotonSoloAdmin(mensaje.botonId);
    if (soloAdmin) return this.diaLibre(barberia, barbero, soloAdmin, true, hoy, ahora, responder, true);
    const tocado = mensaje.botonId ? leerBotonBloqueo(mensaje.botonId) : null;
    if (tocado) {
      if (tocado.fecha !== hoy) {
        await responder({ tipo: "texto", texto: "Ese botón era de otro día. Vuelve a pedirme el bloqueo." });
        return "accion-equipo";
      }
      const inicio = instanteDesdeHoraLocal(hoy, aMinutos(tocado.rango.desde), barberia.zonaHoraria);
      const fin = instanteDesdeHoraLocal(hoy, aMinutos(tocado.rango.hasta), barberia.zonaHoraria);
      const afectadas = await g.agenda.consultas.citas(barberia.id, barbero.id, inicio, fin);
      try {
        await g.agenda.acciones.bloquear(barberia.id, barbero.id, inicio < ahora ? ahora : inicio, fin);
      } catch (error) {
        if (!(error instanceof ErrorReglaNegocio) && !(error instanceof ErrorValidacion)) throw error;
        await responder({ tipo: "texto", texto: "No pude bloquear ese horario (¿ya pasó?). Revísalo en el panel." });
        return "accion-equipo";
      }
      let avisados = 0;
      for (const cita of afectadas) {
        const ultimo = await this.d.registro.ultimoEntrante(barberia.id, cita.telefono, numeroParaVentana(barberia));
        if (!dentroDeVentana(ultimo, ahora)) continue;
        const url = await this.urlInvitacion(barberia, { telefono: cita.telefono, nombrePerfil: cita.cliente });
        const hora = etiquetaHora(minutoLocal(cita.inicio, barberia.zonaHoraria));
        const enviado = await this.d.enviador.enviar(barberia, cita.telefono, { tipo: "enlace",
          cuerpo: `Hola${cita.cliente ? ` ${cita.cliente.split(/\s+/)[0]}` : ""}. ${barbero.nombre.split(/\s+/)[0]} no podrá atenderte hoy a las ${hora}. Elige otra hora aquí y disculpa el cambio:`,
          textoBoton: "Elegir otra hora", url }).catch(() => false);
        if (enviado) avisados++;
      }
      const extra = afectadas.length
        ? `Tenías ${afectadas.length === 1 ? "1 cita" : `${afectadas.length} citas`} en ese horario; ${avisados === afectadas.length ? "ya les avisé para que elijan otra hora" : `avisé a ${avisados}. Las demás revísalas en el panel`}.`
        : undefined;
      const hecho = guion.equipo(contenido, "bloquear", "hecho", { "equipo.desde": tocado.rango.desde, "equipo.hasta": tocado.rango.hasta }, { extra });
      if (hecho) await responder(hecho);
      return "accion-equipo";
    }
    if (!mensaje.texto) return null;
    const { ficha } = await g.datos.contexto(barberia.id);
    const rango = leerBloqueo(normalizarFrase(mensaje.texto), tramoDe(ficha, hoy));
    if (!rango) return null;
    if (rango === "no_entendi") {
      const m = guion.equipo(contenido, "bloquear", "no_entendi", {});
      if (m) await responder(m);
      return "accion-equipo";
    }
    const inicio = instanteDesdeHoraLocal(hoy, aMinutos(rango.desde), barberia.zonaHoraria);
    const fin = instanteDesdeHoraLocal(hoy, aMinutos(rango.hasta), barberia.zonaHoraria);
    const afectadas = await g.agenda.consultas.citas(barberia.id, barbero.id, inicio, fin);
    const pregunta = guion.equipo(contenido, "bloquear", "confirmar", {
      "equipo.desde": rango.desde, "equipo.hasta": rango.hasta,
      "equipo.afectadas": afectadas.length ? `Tienes ${afectadas.length === 1 ? "1 cita" : `${afectadas.length} citas`} en ese horario; les mandaré un enlace para elegir otra hora.` : "No tienes citas en ese horario.",
    });
    if (!pregunta || pregunta.tipo !== "botones") return null;
    await responder({ ...pregunta, botones: pregunta.botones.map((b) => b.id === "eq-bloquear-si" ? { ...b, id: idBotonBloqueo(hoy, rango) } : b) });
    return "accion-equipo";
  }

  /**
   * El asistente del equipo: al barbero le habla solo de sus citas; al dueño, de las de toda la barbería.
   * Entiende «mis citas de hoy / mañana / el sábado» y «cómo aparezco en la web»; lo demás recibe su menú.
   */
  private async asistenteEquipo(barberia: BarberiaMensajeria, mensaje: MensajeEntrante, responder: ResponderChat): Promise<boolean> {
    const ahora = this.d.proteccion?.reloj.ahora() ?? new Date();
    const hoy = fechaLocal(ahora, barberia.zonaHoraria);
    const propio = await this.d.guion?.agenda?.consultas.barberoPorTelefono(barberia.id, mensaje.telefono).catch(() => null) ?? null;
    const esDueno = await this.d.directorio.telefonoDueno(barberia.id) === mensaje.telefono;
    const boton = /^eq-citas:(hoy|manana)$/.exec(mensaje.botonId ?? "")?.[1];
    const normalizado = normalizarFrase(mensaje.texto ?? "");
    const consultas = this.d.guion?.agenda?.consultas;
    const presentar = (cuerpo: string, botones: Extract<MensajeSaliente, { tipo: "botones" }>["botones"]) =>
      responder(presentacionInteractiva(barberia.ajustesWhatsapp) && [...cuerpo].length <= 1024
        ? { tipo: "botones", cuerpo, botones } : { tipo: "texto", texto: cuerpo });
    if (!mensaje.botonId && esAgradecimiento(normalizado)) return responder({ tipo: "texto", texto: "¡Con gusto! Si necesitas algo más de la agenda, dime." });
    if (!mensaje.botonId && /^(?:(?:quiero|quisiera|necesito) )?(?:cancelar|cancelame|cancela|anular)(?:$| (?:todo|todas|la de|(?:mi|una|las?|mis) (?:citas?|turnos?|reservas?))\b)/.test(normalizado)) {
      return presentar("Para cancelar una cita, abre su aviso y toca «Cancelar cita», o selecciónala en el panel. No hice ningún cambio.",
        [{ id: idBotonCitasEquipo("hoy"), titulo: "Citas de hoy" }, { id: idBotonCitasEquipo("manana"), titulo: "Citas de mañana" }]);
    }
    const equipo = esDueno || propio ? await consultas?.barberosActivos(barberia.id).catch(() => []) ?? [] : [];
    const pedido: PedidoEquipo = boton ? { tipo: "citas", fecha: boton === "hoy" ? hoy : sumarDias(hoy, 1) }
      : leerBotonConsultaEquipo(mensaje.botonId)
      ?? (mensaje.botonId ? { tipo: "menu" } : leerPedidoEquipo(normalizado, hoy, diaSemana(hoy), equipo));
    const nombreDia = (f: string) => f === hoy ? "hoy" : f === sumarDias(hoy, 1) ? "mañana" : `el ${NOMBRE_DIA[diaFicha(f)]} ${+f.slice(8)}`;
    const mayuscula = (t: string) => `${t[0]!.toUpperCase()}${t.slice(1)}`;
    const otroDia = (f: string) => f === hoy ? sumarDias(hoy, 1) : hoy;
    const primerNombre = (n: string) => n.split(/\s+/)[0]!;
    const solicitado = "barberoId" in pedido ? pedido.barberoId : undefined;
    const general = "todaLaBarberia" in pedido && pedido.todaLaBarberia;
    const elegido = esDueno && solicitado ? equipo.find((b) => b.id === solicitado) : undefined;
    const vistaDueno = esDueno && (general || !!elegido || !propio);
    const barbero = vistaDueno ? null : propio;
    const de = vistaDueno ? elegido?.id ?? (propio || general ? null : undefined) : undefined;
    // Un número de barbero no puede cambiar a la vista general ni consultar la agenda de otro.
    const ajeno = !esDueno && propio && (general || solicitado && solicitado !== propio.id)
      ? "Solo puedo mostrarte *tus* citas y horarios.\n\n" : "";
    const botonCorto = (t: string) => t.length <= 20 ? t : `${t.slice(0, 19)}…`;
    const propias = !!barbero || !!elegido;
    const linea = ({ inicio, servicio, barbero: quien, cliente }: CitaAgendaChat) =>
      `• ${etiquetaHora(minutoLocal(inicio, barberia.zonaHoraria))} · ${servicio.slice(0, 80)}${cliente ? ` · ${primerNombre(cliente).slice(0, 40)}` : ""}${propias ? "" : ` · ${quien.slice(0, 60)}`}`;
    if (pedido.tipo === "citas-varios-dias" && this.d.agendaEquipo) {
      const maxPorDia = Math.floor(16 / pedido.fechas.length);
      const dias = await Promise.all(pedido.fechas.map(async (fecha) => {
        const citas = await this.d.agendaEquipo!(barberia, mensaje.telefono, fecha, de);
        const titulo = `*${mayuscula(nombreDia(fecha).replace(/^el /, ""))}*`;
        if (!citas) return `${titulo}: no pude consultar las citas.`;
        if (!citas.length) return `${titulo}: sin citas.`;
        return `${titulo}: ${citas.length} ${citas.length === 1 ? "cita" : "citas"}\n${citas.slice(0, maxPorDia).map(linea).join("\n")}`
          + (citas.length > maxPorDia ? "\nPídeme ese día para ver más." : "");
      }));
      const titulo = barbero ? "Tus citas" : elegido ? `Citas de *${elegido.nombre}*` : "Citas de la barbería";
      return responder({ tipo: "texto", texto: `${ajeno}${titulo}:\n\n${dias.join("\n\n")}` });
    }
    if (pedido.tipo === "citas") {
      const agenda = await this.d.agendaEquipo?.(barberia, mensaje.telefono, pedido.fecha, de);
      if (agenda) {
        const cuando = nombreDia(pedido.fecha);
        const sujeto = barbero ? "tienes" : elegido ? `*${elegido.nombre}* tiene` : "la barbería tiene";
        const texto = agenda.length
          ? `${ajeno}${mayuscula(cuando)} ${sujeto} ${agenda.length} ${agenda.length === 1 ? "cita" : "citas"}:\n${agenda.slice(0, 15).map(linea).join("\n")}${agenda.length > 15 ? "\nConsulta el resto en el panel." : ""}`
          : `${ajeno}${barbero ? "No tienes" : elegido ? `*${elegido.nombre}* no tiene` : "No hay"} citas ${cuando}.`;
        const libresId = de;
        const botones = [
          { id: idBotonConsultaEquipo("libres", pedido.fecha, libresId), titulo: botonCorto(barbero ? "Mis horas libres" : elegido ? `Libres de ${primerNombre(elegido.nombre)}` : "Horas libres") },
          ...(elegido || esDueno && propio && !vistaDueno ? [{ id: idBotonConsultaEquipo("citas", pedido.fecha, null), titulo: "Citas de todos" }] : []),
          { id: idBotonConsultaEquipo("citas", otroDia(pedido.fecha), de),
            titulo: botonCorto(`${barbero ? "Mis citas" : "Citas"} de ${otroDia(pedido.fecha) === hoy ? "hoy" : "mañana"}`) },
        ].slice(0, 3);
        return this.d.horasLibres ? presentar(texto, botones) : responder({ tipo: "texto", texto });
      }
    }
    if (pedido.tipo === "citas") return responder({ tipo: "texto", texto: `No pude ver la agenda ${nombreDia(pedido.fecha)}. Puedes revisarla en el panel.` });
    if (pedido.tipo === "libres" && this.d.horasLibres && (barbero || esDueno)) {
      const cuando = nombreDia(pedido.fecha);
      const quienes = barbero ? [barbero] : elegido ? [elegido] : equipo.slice(0, 12);
      const libres = await Promise.all(quienes.map(async (b) =>
        ({ b, horas: await this.d.horasLibres!(barberia, b.id, pedido.fecha).catch(() => null) })));
      const resumen = (horas: string[] | null) => horas === null ? "no pude consultarlo" : horas.length
        ? `${horas.slice(0, 12).join(", ")}${horas.length > 12 ? ` y ${horas.length - 12} más` : ""}` : "sin horas libres";
      let cuenta = "";
      if (pedido.conCitas) {
        const agenda = await this.d.agendaEquipo?.(barberia, mensaje.telefono, pedido.fecha, de).catch(() => null);
        if (agenda) cuenta = `${barbero ? "Tienes" : elegido ? `*${elegido.nombre}* tiene` : "La barbería tiene"} ${agenda.length} ${agenda.length === 1 ? "cita" : "citas"} ${cuando}.\n`;
      }
      const cuerpo = quienes.length === 1
        ? `${ajeno}${cuenta}${barbero ? "Tus horas libres" : `Horas libres de *${quienes[0]!.nombre}*`} ${cuando}: ${resumen(libres[0]!.horas)}.`
        : quienes.length ? `${ajeno}${cuenta}Horas libres ${cuando}:\n${libres.map(({ b, horas }) => `• *${b.nombre.slice(0, 60)}*: ${resumen(horas)}`).join("\n")}`
          + (equipo.length > quienes.length ? "\nTambién puedes preguntarme por otro barbero por su nombre." : "")
          : "No encontré barberos activos.";
      return presentar(cuerpo, [
        { id: idBotonConsultaEquipo("citas", pedido.fecha, de), titulo: botonCorto(barbero ? "Mis citas" : elegido ? `Citas de ${primerNombre(elegido.nombre)}` : "Ver las citas") },
        { id: idBotonConsultaEquipo("libres", otroDia(pedido.fecha), de), titulo: `Libres de ${otroDia(pedido.fecha) === hoy ? "hoy" : "mañana"}` },
        ...(barbero ? [{ id: idBotonPedirLibre, titulo: "Mañana no trabajo" }] : []),
      ]);
    }
    if (pedido.tipo === "nombre" && barbero) {
      return responder({ tipo: "texto", texto: `En la web de *${barberia.nombre}* apareces como *${barbero.nombre}*. Si quieres cambiar tu nombre o tu foto, pídeselo al admin.` });
    }
    const saludo = esSaludoEquipo(normalizado) || !!mensaje.botonId;
    const intro = saludo ? propio ? `¡Hola, ${primerNombre(propio.nombre)}! 👋` : "¡Hola! 👋" : "No entendí bien el pedido.";
    if (propio) {
      const guia = esDueno ? "¿Quieres ver tus citas o la agenda de la barbería? Por ejemplo: «mis citas de mañana» o «citas de todos mañana»."
        : "Puedo mostrarte tus citas o tus horas libres. También puedes decirme «mañana no trabajo».";
      return presentar(`${intro} ${guia}`, [
        { id: idBotonCitasEquipo("hoy"), titulo: "Mis citas de hoy" }, { id: idBotonCitasEquipo("manana"), titulo: "Mis citas de mañana" },
        esDueno ? { id: idBotonConsultaEquipo("citas", hoy, null), titulo: "Agenda de todos" } : { id: idBotonPedirLibre, titulo: "Mañana no trabajo" },
      ]);
    }
    if (!esDueno) {
      return responder({ tipo: "texto", texto: `${intro} Por aquí te llegarán los avisos de tus citas de *${barberia.nombre}*.` });
    }
    return presentar(`${intro} ¿Qué quieres revisar de *${barberia.nombre}*? Puedes pedirme las citas de todos, las de un barbero o los horarios libres.`,
      [{ id: idBotonCitasEquipo("hoy"), titulo: "Citas de hoy" }, { id: idBotonCitasEquipo("manana"), titulo: "Citas de mañana" },
        { id: idBotonConsultaEquipo("libres", hoy, null), titulo: "Horas libres de hoy" }]);
  }

  /**
   * «hoy no trabajaré», «el sábado no vengo»: si el barbero no tiene citas ese día, pide confirmar y cierra su agenda
   * (la web deja de ofrecer sus horarios). Si tiene citas, ofrece avisar a sus clientes y proponerles otro barbero
   * (el cliente decide) o solo avisar al admin. Nada se cancela sin que el cliente o el admin lo decidan.
   */
  private async diaLibre(barberia: BarberiaMensajeria, barbero: { id: string; nombre: string; telefono: string }, fecha: string,
    confirmado: boolean, hoy: string, ahora: Date, responder: ResponderChat, soloAdmin = false): Promise<ResultadoAtencion> {
    const g = this.d.guion!;
    const agenda = g.agenda!;
    if (fecha < hoy) {
      await responder({ tipo: "texto", texto: "Ese botón era de un día que ya pasó. Vuelve a escribirme." });
      return "accion-equipo";
    }
    const nombre = `${NOMBRE_DIA[diaFicha(fecha)]} ${+fecha.slice(8)}`;
    const dia = fecha === hoy ? `hoy (${nombre})` : fecha === sumarDias(hoy, 1) ? `mañana (${nombre})` : nombre;
    // «Tienes 2 citas mañana (…)», «… el viernes 25»: «el» solo antes del nombre del día.
    const elDia = fecha === hoy || fecha === sumarDias(hoy, 1) ? dia : `el ${dia}`;
    const inicio = instanteDesdeHoraLocal(fecha, 0, barberia.zonaHoraria);
    const fin = instanteDesdeHoraLocal(sumarDias(fecha, 1), 0, barberia.zonaHoraria);
    const citas = await agenda.consultas.citas(barberia.id, barbero.id, inicio < ahora ? ahora : inicio, fin);
    if (citas.length) {
      const lista = citas.map((c) => `${etiquetaHora(minutoLocal(c.inicio, barberia.zonaHoraria))}${c.cliente ? ` ${c.cliente.split(/\s+/)[0]}` : ""}`);
      const resumen = `Tienes ${citas.length === 1 ? "1 cita" : `${citas.length} citas`} ${elDia} (${lista.join(", ")}).`;
      if (this.d.reubicar && !soloAdmin) {
        const esDueno = await this.d.directorio.telefonoDueno(barberia.id) === barbero.telefono;
        await responder({ tipo: "botones",
          cuerpo: this.d.traspasar
            ? `${resumen}\n\n¿Se las paso a otro barbero? Primero le pregunto a él y luego a cada cliente; nada se mueve sin su «sí».`
            : `${resumen}\n\n¿Aviso a tus clientes y les propongo otro barbero libre a la misma hora? Cada uno decide con un botón; nada se mueve sin su «sí».`,
          botones: [this.d.traspasar ? { id: idBotonPasar(fecha), titulo: "Pasar a otro barbero" } : { id: idBotonReubicar(fecha), titulo: "Avisar y proponer" },
            ...(esDueno ? [] : [{ id: idBotonSoloAdmin(fecha), titulo: "Que lo vea el admin" }]),
            { id: "eq-libre-no", titulo: "No, sí voy" }] });
        return "accion-equipo";
      }
      const avisado = await g.avisos.diaLibre(barberia, barbero, dia, lista).catch(() => false);
      await responder({ tipo: "texto", texto: `${resumen} No cerré tu agenda: ${avisado ? "ya le avisé al admin para que lo resuelva." : "muévelas o cancélalas desde el panel antes de cerrar el día."}` });
      return "accion-equipo";
    }
    if (!confirmado) {
      await responder({ tipo: "botones", cuerpo: `¿Cierro tu agenda de *${dia}*? No tienes citas ese día; la web dejará de ofrecer tus horarios ese día${await this.d.directorio.telefonoDueno(barberia.id) === barbero.telefono ? "" : " y le avisaré al admin"}.`,
        botones: [{ id: idBotonDiaLibre(fecha), titulo: "Sí, cerrar" }, { id: "eq-libre-no", titulo: "No" }] });
      return "accion-equipo";
    }
    try {
      await agenda.acciones.bloquear(barberia.id, barbero.id, inicio < ahora ? ahora : inicio, fin);
    } catch (error) {
      if (!(error instanceof ErrorReglaNegocio) && !(error instanceof ErrorValidacion)) throw error;
      await responder({ tipo: "texto", texto: "No pude cerrar tu agenda de ese día. Revísalo en el panel." });
      return "accion-equipo";
    }
    const avisado = await g.avisos.diaLibre(barberia, barbero, dia, []).catch(() => false);
    await responder({ tipo: "texto", texto: `Listo. Cerré tu agenda de *${dia}*: la web ya no ofrece tus horarios ese día.${avisado ? " Le avisé al admin." : ""}` });
    return "accion-equipo";
  }

  /** «Avisar y proponer»: primero el motivo que verá el cliente; con el motivo, se avisa y se propone otro barbero. */
  private async reubicar(barberia: BarberiaMensajeria, barbero: { id: string; nombre: string; telefono: string }, fecha: string,
    motivo: MotivoDiaLibre | null, hoy: string, responder: ResponderChat): Promise<ResultadoAtencion> {
    if (!this.d.reubicar || fecha < hoy) {
      await responder({ tipo: "texto", texto: "Ese botón ya no vale. Vuelve a escribirme, por ejemplo: «mañana no trabajo»." });
      return "accion-equipo";
    }
    if (!motivo) {
      await responder({ tipo: "botones", cuerpo: "¿Qué motivo les digo a tus clientes? Elige uno; no doy más detalles.",
        botones: [{ id: idBotonReubicar(fecha, "personales"), titulo: "Motivos personales" },
          { id: idBotonReubicar(fecha, "salud"), titulo: "Salud" }, { id: idBotonReubicar(fecha, "ninguno"), titulo: "Sin motivo" }] });
      return "accion-equipo";
    }
    const r = await this.d.reubicar.proponer(barberia, barbero, fecha, motivo);
    await responder({ tipo: "texto", texto: r.texto });
    return "accion-equipo";
  }

  /** «Pasar a otro barbero»: lista de barberos, luego el motivo, luego se le pregunta al elegido. */
  private async pasar(barberia: BarberiaMensajeria, barbero: { id: string; nombre: string; telefono: string },
    { fecha, destinoId, motivo }: { fecha: string; destinoId: string | null; motivo: MotivoDiaLibre | null }, hoy: string,
    responder: ResponderChat): Promise<ResultadoAtencion> {
    const t = this.d.traspasar;
    if (!t || fecha < hoy) {
      await responder({ tipo: "texto", texto: "Ese botón ya no vale. Vuelve a escribirme, por ejemplo: «mañana no trabajo»." });
      return "accion-equipo";
    }
    if (!destinoId) await responder(await t.elegir(barberia, barbero, fecha));
    else if (!motivo) {
      await responder({ tipo: "botones", cuerpo: "¿Qué motivo les digo a tus clientes? Elige uno; no doy más detalles.",
        botones: [{ id: idBotonPasar(fecha, destinoId, "personales"), titulo: "Motivos personales" },
          { id: idBotonPasar(fecha, destinoId, "salud"), titulo: "Salud" }, { id: idBotonPasar(fecha, destinoId, "ninguno"), titulo: "Sin motivo" }] });
    } else await responder(await t.solicitar(barberia, barbero, destinoId, fecha, motivo));
    return "accion-equipo";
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
      // La confirma el admin al verificar el adelanto: se le vuelve a mostrar el QR.
      const cobro = error instanceof AdelantoPendiente ? await this.d.adelantos?.cobroDeReserva(barberia, reservaId) : null;
      if (cobro) {
        await responder(cobro);
        return "conversacion-atendida";
      }
      if (!(error instanceof ErrorReglaNegocio)) throw error;
      await responder(textos.reservaNoModificable());
      return "reserva-no-modificable";
    }

    if (accion === "confirmar") {
      await responder(textos.reservaConfirmada(armarAviso(barberia, reserva)));
      return "confirmada";
    }
    const url = await this.urlInvitacion(barberia, { ...mensaje, nombrePerfil: reserva.nombreCliente ?? mensaje.nombrePerfil });
    await responder(textos.reservaCancelada({ url }));
    return "cancelada";
  }

  private async urlInvitacion(barberia: BarberiaMensajeria, mensaje: Pick<MensajeEntrante, "telefono" | "nombrePerfil">, pre?: PreseleccionReserva) {
    const token = await this.d.firmador.firmarInvitacion({
      barberiaId: barberia.id,
      telefono: mensaje.telefono,
      nombre: mensaje.nombrePerfil,
    });
    const url = enlaceReserva(this.d.config.urlFrontend, barberia.slug, token);
    const extra = new URLSearchParams({ ...(pre?.barberoId && { barbero: pre.barberoId }), ...(pre?.servicioId && { servicio: pre.servicioId }) });
    return extra.size ? `${url}&${extra}` : url;
  }
}

function aMinutos(hora: string): number {
  return Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
}
