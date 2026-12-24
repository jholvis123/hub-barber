import { esConsultable } from "../../../domain/guion-bot/consulta-equipo.js";
import { esCierreCorto, esDespedida, textoDespedida, yaSeDespidio } from "../../../domain/guion-bot/despedida.js";
import { esSaludo } from "./atencion-whatsapp.js";
import { ErrorConflicto, ErrorNoEncontrado, ErrorReglaNegocio, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { diaSemana, etiquetaHora, fechaLocal, leerFecha, minutoLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import { fechasDeConsulta } from "../../../domain/guion-bot/bloqueo-chat.js";
import { diaFicha, NOMBRE_DIA } from "../../../domain/guion-bot/ficha-bot.js";
import type { BarberiaPublicaDto } from "../../barberias/dto/barberia-publica.dto.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { ConsultarDisponibilidad } from "../../disponibilidad/casos/consultar-disponibilidad.js";
import { CotizacionReservaCambio, type CrearReserva } from "../../reservas/casos/crear-reserva.js";
import type { ReprogramarReservaCliente } from "../../reservas/casos/reprogramar-reserva-cliente.js";
import type { AjustesWhatsapp } from "../puertos/conexiones-whatsapp.js";
import type { ClaveConversacion, ConsultaAgendaChat, ConversacionesWhatsapp, EstadoConversacion, HorarioChat, OpcionConversacion, OpcionTocable, RespuestaConversacion, SeleccionConversacion, TurnoConversacional } from "../puertos/conversaciones-whatsapp.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import { contextoInterpretacion, esAgradecimiento, fechaDeChat, intencionPorPalabras, minimizarMemoria, minimizarTexto, normalizarChat, palabrasClave, OPCIONES_CHAT_POR_PAGINA, redactarCredenciales, reglaChat, solicitudFueraDeAlcance } from "../mensajes/lenguaje-conversacion.js";
import { INTENCIONES_CONVERSACION, PREFERENCIAS_ESTILO, type IntencionCatalogo, type InterpretadorConversacion, type LecturaConversacion, type MotorConversacion } from "../puertos/interpretador-conversacion.js";
import type { ProteccionChatWhatsapp } from "../puertos/proteccion-chat-whatsapp.js";
import { fundamentarCatalogo } from "../mensajes/fundamentar-catalogo.js";
import { redactarHechoCatalogo, redactarResumenVerificado } from "../mensajes/redaccion-conversacional.js";
import { BuscarAgendaChat, claveHorario } from "./buscar-agenda-chat.js";
import type { MedicionChat } from "../puertos/medicion-chat.js";
import { normalizarFrase } from "../../../domain/guion-bot/guion.js";
import type { DatosGuion } from "../puertos/datos-guion.js";
import { ResponderGuion, fuentesReales, type EntradaGuion, type MensajeNoTexto, type PreseleccionReserva } from "./responder-guion.js";

interface DatosConversacion {
  barberiaId: string;
  slug: string;
  canal: string;
  interlocutor: string;
  telefono: string;
  nombre: string | null;
  texto: string;
  ajustes: AjustesWhatsapp;
  motor?: MotorConversacion;
  memoriaMensajes?: number;
  memoriaHoras?: number;
  vigente?: () => Promise<boolean>;
  cliente?: Parameters<InterpretadorConversacion["interpretar"]>[1]["cliente"];
  recibidoEn?: Date;
  desdeVoz?: boolean;
  revisionCatalogo?: bigint;
  /** Botón o fila tocada (`o:`, `a:`, `c:`, `d:`, `g:`). */
  botonId?: string | null;
  /** El cliente mandó un audio, una foto u otra cosa que no es texto. */
  noTexto?: MensajeNoTexto;
  /** Enlace personal a la web de reservas, con servicio o barbero ya elegidos. */
  enlaceReserva?: (pre?: PreseleccionReserva) => Promise<string>;
  /** Página «Cómo llegar» de la web (mapa y ruta hasta la barbería). */
  enlaceComoLlegar?: string;
  colorPrimario?: string | null;
}

export interface CitaConversacion {
  id: string;
  inicio: Date;
  servicio: { nombre: string };
  barbero: { nombre: string };
}

interface Dependencias {
  conversaciones: ConversacionesWhatsapp;
  /**
   * Producción: las citas nuevas se cierran en la web y el chat solo informa. El motor de reserva por
   * chat sigue vivo porque «Cambiar hora» lo usa; las pruebas del motor lo encienden con true.
   */
  reservaEnChat?: boolean;
  catalogo: { ejecutar(slug: string, barberiaId: string, revision?: bigint): Promise<BarberiaPublicaDto> };
  disponibilidad: Pick<ConsultarDisponibilidad, "ejecutar"> & Partial<Pick<ConsultarDisponibilidad, "rango">>;
  horizonteAgenda?: number;
  medicion?: Pick<MedicionChat, "medir">;
  crear: Pick<CrearReserva, "ejecutar">;
  reservas: ReservasCliente;
  listar: (barberiaId: string, telefono: string, ahora: Date) => Promise<CitaConversacion[]>;
  reloj: Reloj;
  interpretador?: InterpretadorConversacion;
  proteccion?: Pick<ProteccionChatWhatsapp, "registrar">;
  reprogramar?: ReprogramarReservaCliente["ejecutar"];
  /** Guion general del bot: situaciones fuera de la agenda (horario del local, pagos, quejas…). */
  guion?: DatosGuion;
}

const MENU: EstadoConversacion = { paso: "menu" };
const VIGENCIA_PROPUESTA_MS = 10 * 60_000;
const requiereConfirmacion = (paso: EstadoConversacion["paso"]) => paso.startsWith("confirmar");
const POR_PAGINA = OPCIONES_CHAT_POR_PAGINA;
const listaNatural = new Intl.ListFormat("es-BO", { type: "conjunction" });
const EVENTOS_MEMORIA = new Set<string>([...INTENCIONES_CONVERSACION, "mensaje", "menu", "servicio", "barbero", "fecha", "hora",
  "confirmar", "confirmar-cita", "confirmar-cancelacion", "lista", "elegir-reprogramacion", "confirmar-reprogramacion"]);

/** Solo la cortesía puede venir del proveedor. El contenido del negocio se compone aparte. */
const FORMULAS_CORTESIA = new Set([
  "hola", "buenas", "claro", "dale", "perfecto", "listo", "ya", "con gusto", "por supuesto", "te ayudo",
  "aqui estoy", "como te ayudo", "encantado", "encantada", "gracias", "que tal", "muy bien", "buen dia",
  "buenos dias", "buenas tardes", "buenas noches",
]);
function cortesia(texto: string | null | undefined, emojis?: boolean, breve?: boolean) {
  const partes = texto?.split(/[,.¡!¿?]+/).map(normalizarChat).filter(Boolean) ?? [];
  if (!partes.length || partes.length > (breve ? 2 : 3) || !partes.every((p) => FORMULAS_CORTESIA.has(p))) return "";
  return `${texto!.trim()}${emojis ? " 🙂" : ""}`;
}

function opciones(estado: EstadoConversacion, titulo: string, numeradas = false): RespuestaConversacion {
  const total = estado.opciones ?? [];
  const pagina = estado.pagina ?? 0;
  const inicio = pagina * POR_PAGINA;
  const visibles = total.slice(inicio, inicio + POR_PAGINA);
  const lista = visibles.map((opcion) => opcion.texto);
  const intercambio = estado.intercambioCatalogo;
  if (estado.paso === "lista" && estado.listaDe === "servicios" && intercambio) {
    estado = { ...estado, intercambioCatalogo: { ...intercambio,
      mostrados: [...new Set([...intercambio.mostrados, ...visibles.map((opcion) => opcion.id)])].slice(-64),
    } };
  }
  if (numeradas || estado.paso === "cancelar") {
    return { estado, texto: `${titulo}\n${lista.map((texto, i) => `${i + 1}. ${texto}`).join("\n")}` };
  }
  return { estado, texto: `${titulo} ${listaNatural.format(lista)}.${inicio + POR_PAGINA < total.length ? " Si quieres, te muestro más opciones." : ""}` };
}

function mostrar(paso: EstadoConversacion["paso"], lista: OpcionConversacion[], titulo: string, estado = MENU): RespuestaConversacion {
  if (!lista.length) return { estado, texto: "Por ahora no tengo opciones disponibles para eso." };
  return opciones({ ...estado, paso, opciones: lista, pagina: 0 }, titulo);
}

const PASOS_CON_LISTA = new Set<EstadoConversacion["paso"]>(["servicio", "barbero", "hora", "cancelar", "elegir-reprogramacion", "lista"]);
const DIAS_TOCABLES: Record<string, string> = { "d:hoy": "hoy", "d:manana": "mañana", "d:pasado": "pasado mañana" };

/** Firma de la pregunta de confirmación vigente: un «Sí» viejo no confirma una propuesta nueva. */
function firmaConfirmacion(estado: EstadoConversacion) {
  const base = `${estado.paso}:${estado.inicio ?? estado.reservaId ?? ""}`;
  if (estado.paso === "confirmar-cancelacion" && estado.inicioAnterior) return `${base}:${estado.inicioAnterior}`;
  return estado.paso === "confirmar"
    ? `${base}:${estado.servicioId}:${estado.barberoId}:${estado.cotizacion?.precioCentavos}:${estado.cotizacion?.duracionMin}:${estado.cotizacion?.moneda}`
    : base;
}

/**
 * Traduce un toque al comando escrito equivalente, comprobando que la opción sigue en pantalla.
 * undefined: no es un toque de la conversación; null: la lista o la propuesta ya cambió.
 */
function leerToque(botonId: string, estado: EstadoConversacion): string | null | undefined {
  if (botonId === "o:mas") return estado.opciones?.length ? "mas" : null;
  if (DIAS_TOCABLES[botonId]) return estado.intencion ? DIAS_TOCABLES[botonId] : null;
  const opcion = /^o:([1-8]):(.+)$/.exec(botonId);
  if (opcion) {
    const n = Number(opcion[1]);
    return n <= POR_PAGINA && estado.opciones?.[(estado.pagina ?? 0) * POR_PAGINA + n - 1]?.id === opcion[2] ? String(n) : null;
  }
  const agenda = /^a:([1-8]):(.+)$/.exec(botonId);
  if (agenda) {
    const horario = estado.agenda?.opciones[Number(agenda[1]) - 1];
    return !estado.opciones?.length && horario && claveHorario(horario) === agenda[2] ? agenda[1]! : null;
  }
  const confirmacion = /^c:(si|no):(.+)$/.exec(botonId);
  if (confirmacion) {
    if (!requiereConfirmacion(estado.paso) || firmaConfirmacion(estado) !== confirmacion[2]) return null;
    return confirmacion[1] === "no" ? "no" : estado.paso === "confirmar-cita" ? "confirmar cita" : "confirmar";
  }
  return undefined;
}

/** Qué puede tocar el cliente después de esta respuesta; solo cuando la respuesta acaba de mostrarlo. */
const SALUDO_INICIAL = /^(hola+|holi+s?|ola+|buenas+|buen(?:os|as)? (?:dias?|tardes|noches)|buen dia|que tal|hey)\b/;
/** Cuando no hay contexto para una pregunta más concreta, se ofrecen ejemplos y atajos. */
export const PEDIR_REPETIR_VOZ = "¿Buscas horarios libres o quieres ver tus citas? Puedes elegir una opción o decirme qué necesitas.";

/**
 * Cómo empieza la respuesta, según cómo llegó el pedido:
 * - «Hola, quería un corte mañana»: un «¡Hola!» corto delante de la respuesta al pedido (el saludo solo ya recibe la bienvenida).
 * - Nota de voz que no se entendió: se le pide al cliente que la repita. A un audio entendido se responde directo,
 *   sin repetirle lo que dijo.
 */
function conEntrada(r: RespuestaConversacion, datos: DatosConversacion): RespuestaConversacion {
  if (datos.desdeVoz && r.aclaracion && r.estado.paso === "menu" && r.fallback !== "limite" && !r.silenciar && !datos.botonId) {
    return { ...r, texto: datos.ajustes.funciones.horarios ? PEDIR_REPETIR_VOZ : "¿Quieres ver tus citas? También puedes decirme qué necesitas.",
      tocables: [
        ...(datos.ajustes.funciones.horarios ? [{ id: "m:horarios", titulo: "Ver horarios libres" }] : []),
        { id: "m:citas", titulo: "Mis citas" },
        ...(datos.ajustes.funciones.cancelaciones ? [{ id: "m:cancelar", titulo: "Cancelar una cita" }] : []),
      ] };
  }
  if (r.guion || r.vista === "menu" || r.silenciar || r.aclaracion || datos.botonId || !datos.texto.trim() || !r.texto.trim()) return r;
  const normal = normalizarChat(datos.texto).replace(/[,;:!¡?¿.]+/g, " ").replace(/\s+/g, " ").trim();
  const yaSaluda = /^[\s¡!*_]*(hola|buen[oa]s?|que tal)/i.test(r.texto);
  // Un saludo solo ya recibe la bienvenida (vista menú); aquí el saludo vino con un pedido.
  if (!SALUDO_INICIAL.test(normal) || yaSaluda) return r;
  const poner = (texto: string) => `¡Hola! ${texto}`;
  return { ...r, texto: poner(r.texto), ...(r.web?.cuerpo && { web: { ...r.web, cuerpo: poner(r.web.cuerpo) } }) };
}

function tocables(barberia: BarberiaPublicaDto, previo: EstadoConversacion, r: RespuestaConversacion, propuesta: boolean): OpcionTocable[] | undefined {
  if (r.silenciar || r.abrirWeb || r.fallback === "limite") return undefined;
  if (r.tocables?.length) return r.tocables;
  const e = r.estado;
  if (requiereConfirmacion(e.paso)) {
    if (!propuesta && !r.aclaracion && firmaConfirmacion(e) === firmaConfirmacion(previo)) return undefined;
    const firma = firmaConfirmacion(e);
    const cambiarHora = e.paso === "confirmar" || e.paso === "confirmar-reprogramacion";
    return e.paso === "confirmar-cancelacion" ? [
      { id: `c:si:${firma}`, titulo: "Sí, cancelar" },
      { id: `c:no:${firma}`, titulo: "Conservar cita" },
    ] : [{ id: `c:si:${firma}`, titulo: "Sí, confirmar" }, { id: `c:no:${firma}`, titulo: cambiarHora ? "Otra hora" : "No" }];
  }
  if (e.opciones?.length && PASOS_CON_LISTA.has(e.paso)) {
    if (e.opciones === previo.opciones && e.pagina === previo.pagina && !r.aclaracion) return undefined;
    const inicio = (e.pagina ?? 0) * POR_PAGINA;
    const visibles = e.opciones.slice(inicio, inicio + POR_PAGINA).map((o, i) => {
      const [titulo, ...resto] = o.texto.split(" — ");
      return { id: `o:${i + 1}:${o.id}`, titulo: titulo!, ...(resto.length ? { descripcion: resto.join(" — ") } : {}) };
    });
    return inicio + POR_PAGINA < e.opciones.length ? [...visibles, { id: "o:mas", titulo: "Ver más opciones" }] : visibles;
  }
  if (e.agenda?.opciones.length && !e.opciones?.length && e.agenda !== previo.agenda) {
    return e.agenda.opciones.slice(0, 8).map((h, i) => {
      const barbero = barberia.barberos.find((b) => b.id === h.barberoId)?.nombre;
      return { id: `a:${i + 1}:${claveHorario(h)}`, titulo: `${h.hora} · ${h.fecha}`, ...(barbero ? { descripcion: `Con ${barbero}` } : {}) };
    });
  }
  if (e.paso === "fecha" && e.intencion && (previo.paso !== "fecha" || r.aclaracion)) {
    return [{ id: "d:hoy", titulo: "Hoy" }, { id: "d:manana", titulo: "Mañana" }, { id: "d:pasado", titulo: "Pasado mañana" }];
  }
  return undefined;
}

function menu(datos: DatosConversacion, nombre: string): RespuestaConversacion {
  const f = datos.ajustes.funciones;
  const comandos = [f.servicios && "servicios", f.barberos && "barberos", f.horarios && "horarios",
    f.reservas && "reservar", f.cancelaciones && "cancelar", "web", "equipo"].filter(Boolean);
  const indicacion = datos.motor === "reglas" ? "Escribe:" : "Cuéntame qué necesitas o elige una opción:";
  return { estado: MENU, texto: `${datos.ajustes.bienvenida || `Hola, te damos la bienvenida a ${nombre}.`}\n\n${indicacion} ${comandos.join(" · ")}.` };
}

/** El cliente escribió hace menos de una hora: un nuevo «hola» no repite la tarjeta de bienvenida. */
function enConversacion(estado: EstadoConversacion, ahora: Date): boolean {
  return !!estado.ultimoEntranteEn && +ahora - Date.parse(estado.ultimoEntranteEn) < 60 * 60_000;
}

export class ConversarWhatsapp {
  private readonly agenda: BuscarAgendaChat;
  private readonly responderGuion = new ResponderGuion();

  constructor(private readonly d: Dependencias) {
    this.agenda = new BuscarAgendaChat(d.disponibilidad, d.horizonteAgenda);
  }

  registrarEnvio(clave: ClaveConversacion, operacion: string, ahora: Date, respuesta: RespuestaConversacion, limite: number) {
    return this.d.conversaciones.registrarEnvio?.(clave, operacion, ahora, { turno: respuesta.turnoPorEntregar, limite,
      muestraPropuesta: !!respuesta.muestraPropuesta, intercambio: respuesta.intercambioPorEntregar, agenda: respuesta.agendaPorEntregar });
  }

  async ejecutar(datos: DatosConversacion): Promise<RespuestaConversacion> {
    if (!datos.ajustes.chatbot) {
      return { estado: MENU, texto: "La reserva por chat está desactivada. Puedes continuar en la web.", abrirWeb: datos.texto.trim().toLowerCase() === "web" };
    }
    const ahora = this.d.reloj.ahora();
    const barberia = await this.d.catalogo.ejecutar(datos.slug, datos.barberiaId, datos.revisionCatalogo);
    if (barberia.id !== datos.barberiaId) throw new ErrorNoEncontrado("Barbería no encontrada");
    const clave = { barberiaId: datos.barberiaId, canal: datos.canal, interlocutor: datos.interlocutor };
    return this.d.conversaciones.procesar(clave, ahora, async (estado) => {
      // Web primero: una reserva nueva que quedó a medias en el chat (de antes del cambio) no debe dirigir
      // la conversación; mover una cita existente (reprogramar) sí sigue aquí.
      if (!this.d.reservaEnChat && estado.intencion === "reservar" && !estado.reservaId && estado.paso !== "menu") {
        estado = { ...MENU, memoria: estado.memoria, iniciada: estado.iniciada, ultimoEntranteEn: estado.ultimoEntranteEn };
      }
      // Un saludo («hola», «buenos días») empieza siempre una conversación nueva, con la bienvenida:
      // no se queda en una lista o un paso anterior. Se conserva solo la memoria del cliente.
      if (!datos.botonId && esSaludo(datos.texto)) {
        estado = { ...MENU, memoria: estado.memoria, ultimoEntranteEn: estado.ultimoEntranteEn };
      }
      if (datos.recibidoEn && estado.ultimoEntranteEn && +datos.recibidoEn < Date.parse(estado.ultimoEntranteEn)) {
        return { estado, motor: "reglas", texto: "Ese mensaje llegó fuera de orden. Responde al último mensaje para continuar.",
          ...(datos.cliente && { silenciar: true }) };
      }
      if (solicitudFueraDeAlcance(datos.texto) || redactarCredenciales(datos.texto) !== datos.texto) {
        await this.d.proteccion?.registrar(datos.barberiaId, "politica", ahora);
        return { estado: { ...estado, entrega: datos.cliente?.operacion }, motor: "reglas",
          texto: "Puedo ayudarte con servicios, horarios y tus citas en esta barbería." };
      }
      const limite = Math.min(10, datos.memoriaMensajes ?? 10);
      const historial = limite === 0 ? [] : (estado.historial ?? []).filter((h) =>
        (h?.rol === "cliente" || h?.rol === "asistente") && EVENTOS_MEMORIA.has(h.evento)).slice(-limite);
      const turnos = limite ? (estado.turnos ?? []).filter((t) => typeof t?.cliente === "string" && typeof t?.asistente === "string").slice(-limite) : [];
      estado = { ...estado, historial, turnos, memoria: limite ? estado.memoria : undefined,
        preferenciaEstilo: limite ? estado.preferenciaEstilo : undefined, intercambioCatalogo: limite ? estado.intercambioCatalogo : undefined,
        iniciada: estado.iniciada ?? !!historial.length };
      // Un toque se resuelve por reglas, como si el cliente hubiera escrito el comando. Si la lista ya cambió, se vuelve a preguntar.
      const toque = datos.botonId ? leerToque(datos.botonId, estado) : undefined;
      if (toque === null) {
        const pregunta = this.aclarar(estado, true);
        return { estado, motor: "reglas", texto: `Esa opción ya no está vigente. ${pregunta.texto}`,
          tocables: tocables(barberia, { paso: "menu" }, { ...pregunta, aclaracion: true }, requiereConfirmacion(estado.paso)) };
      }
      // Gracias y despedidas: una sola respuesta con la hora del local; después, otro «gracias» u «ok» no se contesta.
      if (!datos.botonId && !requiereConfirmacion(estado.paso)) {
        const despedida = !datos.noTexto && esDespedida(datos.texto);
        if (yaSeDespidio(estado.despedidaEn, ahora) && (despedida || datos.noTexto || esCierreCorto(datos.texto))) {
          return { estado, motor: "reglas", texto: "", silenciar: true, despedida: true };
        }
        if (despedida) {
          return { estado: { ...estado, paso: "menu", opciones: undefined, despedidaEn: ahora.toISOString(), aclaraciones: undefined },
            motor: "reglas", texto: textoDespedida(datos.nombre, ahora, barberia.zonaHoraria) };
        }
      }
      if (estado.despedidaEn) estado = { ...estado, despedidaEn: undefined };
      const delGuion = toque ? null : await this.guion(datos, barberia, estado, ahora);
      if (toque) datos = { ...datos, texto: toque, motor: "reglas" };
      let respuesta = delGuion ?? await this.decidir(datos, barberia, estado, ahora);
      // La IA reconoció un tema del guion que las frases no cubrían («ubi porfa»): responde el guion.
      if (respuesta.temaGuion) {
        const tema = await this.guion(datos, barberia, estado, ahora, respuesta.temaGuion);
        respuesta = tema ? { ...tema, motor: respuesta.motor, modelo: respuesta.modelo } : { ...this.aclarar(estado), motor: "reglas" };
      }
      // Lo que no entendió va a la bandeja del superadmin, para sumarlo al guion, y se le consulta al dueño.
      // No mientras espera un «sí» o «no» del cliente: ahí la aclaración es pedirle que confirme.
      if (respuesta.aclaracion && !requiereConfirmacion(estado.paso) && !toque && !datos.botonId && datos.texto.trim() && this.d.guion) {
        const texto = minimizarMemoria(datos.texto, datos.nombre, datos.telefono, 200);
        if (texto !== "[contenido omitido]") {
          await this.d.guion.noEntendida(datos.barberiaId, texto, normalizarFrase(texto)).catch(() => {});
          // Una pregunta con contenido se le puede pasar al dueño (lo decide quien envía la respuesta).
          if (esConsultable(texto)) respuesta = { ...respuesta, consultable: texto };
        }
      }
      // Web primero: el chat informa y la cita nueva se cierra siempre en la página de reservas.
      const e = respuesta.estado;
      // Solo si ESTE mensaje avanzó la reserva o pidió horas: una reserva a medias guardada de antes no
      // convierte un «hola» o una pregunta del local en un enlace.
      const avanzo = e.agenda !== estado.agenda || e.paso !== estado.paso || e.intencion !== estado.intencion
        || e.servicioId !== estado.servicioId || e.barberoId !== estado.barberoId || e.fecha !== estado.fecha;
      if (!this.d.reservaEnChat && avanzo && respuesta.vista !== "menu" && !respuesta.aclaracion && !respuesta.silenciar && !respuesta.guion
        && !respuesta.abrirWeb && e.intencion !== "reprogramar" && !e.reservaId
        && (e.intencion === "reservar" || !!e.agenda?.opciones.length || e.intencion === "horarios" && e.paso === "hora" && !!e.opciones?.length)) {
        respuesta = await this.haciaLaWeb(datos, barberia, respuesta, ahora);
      }
      respuesta = conEntrada(respuesta, datos);
      if (respuesta.silenciar || datos.vigente && !await datos.vigente()) return { ...respuesta, estado, silenciar: true };
      const aclaraciones = respuesta.aclaracion && respuesta.fallback !== "limite" && !requiereConfirmacion(estado.paso)
        ? Math.min(3, (estado.aclaraciones ?? 0) + 1) : undefined;
      if (aclaraciones === 3 && !respuesta.tocables?.length) respuesta.texto = "No logré entenderte. Puedes decirme qué servicio buscas y para cuándo, o escribir «quiero hablar con una persona».";
      const propuesta = requiereConfirmacion(respuesta.estado.paso) &&
        (respuesta.muestraPropuesta || respuesta.resumenVerificado === "propuesta" || respuesta.estado.paso !== estado.paso ||
          firmaConfirmacion(respuesta.estado) !== firmaConfirmacion(estado));
      const turno: TurnoConversacional | undefined = limite && !respuesta.abrirWeb && respuesta.fallback !== "limite" ? {
        cliente: minimizarMemoria(datos.texto, datos.nombre, datos.telefono, 220),
        // No se incorpora una lista privada de citas ni una confirmación de cancelación al prompt.
        asistente: respuesta.resumenVerificado === "citas" ? "[Se consultaron tus citas]" : minimizarMemoria(respuesta.texto, datos.nombre, datos.telefono, 240),
        intencion: respuesta.evento, en: (datos.recibidoEn ?? ahora).toISOString(),
      } : undefined;
      const memoria = { ...estado.memoria, ...respuesta.estado.memoria };
      for (const clave of ["servicioId", "barberoId", "fecha", "horaSolicitada"] as const) {
        const valor = respuesta.estado[clave] ?? estado[clave];
        if (valor && respuesta.estado.memoria?.[clave] === estado.memoria?.[clave]) memoria[clave] = valor;
      }
      const eventos: NonNullable<EstadoConversacion["historial"]> = [
        ...historial, { rol: "cliente", evento: respuesta.evento ?? respuesta.estado.intencion ?? "mensaje" },
        { rol: "asistente", evento: respuesta.estado.paso },
      ];
      return { motor: "reglas", ...respuesta, muestraPropuesta: !!propuesta, tocables: tocables(barberia, estado, respuesta, !!propuesta),
        ...(datos.cliente && { agendaPorEntregar: respuesta.estado.agenda }),
        ...(datos.cliente && turno && { turnoPorEntregar: turno, intercambioPorEntregar: respuesta.estado.intercambioCatalogo }), estado: {
        ...respuesta.estado, viendoCitas: respuesta.evento === "mis_citas" || undefined,
        memoria: limite ? memoria : undefined, aclaraciones, historial: limite === 0 ? [] : eventos.slice(-limite),
        agenda: datos.cliente && respuesta.estado.agenda ? estado.agenda : respuesta.estado.agenda,
        intercambioCatalogo: datos.cliente ? estado.intercambioCatalogo : limite ? respuesta.estado.intercambioCatalogo ?? estado.intercambioCatalogo : undefined,
        preferenciaEstilo: limite ? respuesta.estado.preferenciaEstilo ?? estado.preferenciaEstilo : undefined,
        ultimoEntranteEn: datos.recibidoEn?.toISOString() ?? estado.ultimoEntranteEn,
        entrega: datos.cliente?.operacion,
        iniciada: datos.cliente ? estado.iniciada : true,
        propuestaVisibleEn: requiereConfirmacion(respuesta.estado.paso) && !propuesta ? estado.propuestaVisibleEn : undefined,
        turnos: !datos.cliente && turno ? [...turnos, turno].slice(-limite) : turnos,
      } };
    }, datos.memoriaHoras);
  }

  /** Situaciones del guion general; null si el mensaje lo resuelve el motor de citas. */
  private async guion(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date,
    tema?: string): Promise<RespuestaConversacion | null> {
    const datosGuion = this.d.guion;
    if (!datosGuion) return null;
    const boton = !tema && datos.botonId?.startsWith("g:") ? datos.botonId : null;
    if (!tema && !boton && !datos.noTexto && (!datos.texto.trim() || datos.botonId)) return null;
    const [contenido, contexto] = await Promise.all([datosGuion.publicado(), datosGuion.contexto(barberia.id)]);
    const enlace = datos.enlaceReserva ?? (async () => `/${barberia.slug}`);
    const entrada: EntradaGuion = {
      barberia, ajustes: datos.ajustes, ahora, nombre: datos.nombre, texto: boton || datos.noTexto ? null : datos.texto,
      botonId: boton, noTexto: tema ? undefined : datos.noTexto, respeto: estado.respeto, nueva: !estado.iniciada && !estado.historial?.length,
      colorPrimario: datos.colorPrimario,
      fuentes: fuentesReales({ datos: datosGuion, disponibilidad: this.d.disponibilidad, listar: this.d.listar }, barberia, datos.telefono, ahora,
        contenido, contexto, enlace, datos.enlaceComoLlegar),
    };
    const salida = tema ? await this.responderGuion.responderTema(entrada, tema) : await this.responderGuion.responder(entrada);
    // Un botón viejo del guion (la situación se apagó): vuelve al menú.
    if (!salida) return boton ? { estado: { ...estado, paso: "menu", opciones: undefined, intencion: undefined }, texto: "", vista: "menu" } : null;
    // A mitad de una confirmación solo interrumpe lo urgente (persona, queja, llego tarde, insultos).
    if (requiereConfirmacion(estado.paso) && !salida.accion && !boton && !datos.noTexto) return null;
    return {
      estado: { ...estado, respeto: salida.situacion === "insulto" ? (estado.respeto ?? 0) + 1 : estado.respeto },
      texto: salida.texto, motor: "reglas",
      guion: { situacion: salida.situacion, variante: salida.variante, mensaje: salida.mensaje,
        ...(salida.accion && { accion: salida.accion }), ...(salida.reservaId && { reservaId: salida.reservaId }) },
    };
  }

  /** Temas del guion y preguntas propias que la IA puede elegir. */
  private async temasGuion(barberiaId: string): Promise<{ id: string; titulo: string }[]> {
    if (!this.d.guion) return [];
    const [contenido, { ficha }] = await Promise.all([this.d.guion.publicado(), this.d.guion.contexto(barberiaId)]);
    return this.responderGuion.temas(contenido, ficha).slice(0, 80);
  }

  private async decidir(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date): Promise<RespuestaConversacion> {
    const texto = normalizarChat(datos.texto);
    const hoy = fechaLocal(ahora, barberia.zonaHoraria);
    if (!datos.botonId && esAgradecimiento(texto)) return { estado, texto: "¡Con gusto! Si necesitas algo más, dime." };
    const reprogramar = /^r:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(datos.botonId ?? "");
    if (reprogramar && datos.ajustes.funciones.reservas && this.d.reprogramar) {
      return this.prepararReprogramacion(datos, barberia, { paso: "elegir-reprogramacion", intencion: "reprogramar" }, reprogramar[1]!, ahora);
    }
    const accionFicha = /^s:(reservar|horarios):(.+)$/.exec(datos.botonId ?? "");
    if (accionFicha) {
      const servicioId = estado.fichaServicioId;
      if (!servicioId || servicioId !== accionFicha[2] || !barberia.servicios.some((s) => s.id === servicioId) ||
        !datos.ajustes.funciones.servicios) {
        return { estado, texto: "Esa ficha ya no está vigente. Puedes volver a consultar el servicio." };
      }
      return this.accionFicha(datos, barberia, estado, ahora, servicioId, accionFicha[1] === "reservar");
    }
    const comando = reglaChat(datos.texto, estado, hoy);
    if (datos.desdeVoz && (comando === "confirmar" || comando === "confirmar cita")) {
      return { estado, aclaracion: true, texto: estado.paso === "confirmar-cancelacion"
        ? "Para confirmar la cancelación, toca «Sí, cancelar» o escribe «sí». Tu cita sigue agendada."
        : "Para confirmar, escribe «sí» o toca el botón de la propuesta." };
    }
    if (comando === "mis_citas" || comando === "cancelar-todas") return this.reglas(datos, barberia, estado, ahora, comando);
    if (/^(?:no (?:quiero |voy a )?cancelar|no canceles)(?:[.! ]|$)/.test(texto) && !/\bsino\b/.test(texto)) {
      return { estado: estado.paso === "cancelar" || estado.paso === "confirmar-cancelacion" ? MENU : estado, texto: "De acuerdo, no cancelé ninguna cita." };
    }
    if (estado.paso === "cancelar" && /^(?:la|el) (?:de|del) /.test(texto) && !/\b(?:no|ni)\b/.test(texto)) {
      const fechas = fechasDeConsulta(normalizarFrase(texto), hoy, diaSemana(hoy));
      if (fechas.length === 1) return this.cancelables(datos, barberia, ahora, { fecha: fechas[0] });
    }
    if (comando && (["confirmar", "confirmar cita", "rechazar", "menu", "web", "equipo", "mas", "anterior", "numerar"].includes(comando) || /^[1-8]$/.test(comando))) {
      await this.d.proteccion?.registrar(datos.barberiaId, "reglas:comando-local", ahora).catch(() => {});
      if (datos.cliente && (comando === "confirmar" || comando === "confirmar cita") && requiereConfirmacion(estado.paso)) {
        if (!await datos.vigente?.()) return { estado, texto: "", silenciar: true };
        if (estado.propuestaVisibleEn === undefined || +ahora - estado.propuestaVisibleEn >= VIGENCIA_PROPUESTA_MS) {
          if (estado.inicio && estado.horaSolicitada && (estado.paso === "confirmar" || estado.paso === "confirmar-reprogramacion")) {
            return this.continuar(barberia, estado, { horaSolicitada: estado.horaSolicitada, franja: "exacta" }, ahora);
          }
          return { ...this.aclarar(estado), muestraPropuesta: true };
        }
        // Solo el botón firmado de la propuesta identifica la respuesta dentro del mismo segundo.
        const segundoPropuesta = Math.floor(estado.propuestaVisibleEn / 1000) * 1000;
        if (datos.recibidoEn && (+datos.recibidoEn < segundoPropuesta ||
          +datos.recibidoEn === segundoPropuesta && !datos.botonId?.startsWith("c:si:"))) {
          return this.aclarar(estado);
        }
      }
      return this.reglas(datos, barberia, estado, ahora, comando);
    }
    const local = () => {
      if (comando) return this.reglas(datos, barberia, estado, ahora, comando);
      if (estado.fichaServicioId && /^(ver horarios|reservar (?:ese )?servicio|horarios de ese servicio)$/.test(texto) &&
        datos.ajustes.funciones.servicios && barberia.servicios.some((s) => s.id === estado.fichaServicioId)) {
        return this.accionFicha(datos, barberia, estado, ahora, estado.fichaServicioId, texto.startsWith("reservar"));
      }
      if (estado.intencion && !datos.ajustes.funciones[estado.intencion === "horarios" ? "horarios" : "reservas"]) return this.aclarar(estado);
      const ventana = /^(hoy|manana|pasado manana|el [a-z]+) (antes|despues) de las ([1-9]|1\d|2[0-3])(?::([0-5]\d))?$/.exec(texto);
      if (ventana && datos.ajustes.funciones.horarios) {
        const fecha = fechaDeChat(ventana[1]!, hoy);
        if (fecha) return this.continuar(barberia, estado.intencion ? estado : { ...MENU, intencion: "horarios", servicioId: estado.memoria?.servicioId },
          { fecha, franja: ventana[2] === "antes" ? "hasta" : "desde", horaSolicitada: `${ventana[3]!.padStart(2, "0")}:${ventana[4] ?? "00"}` }, ahora);
      }
      if (estado.paso === "hora" && estado.opciones?.some((o) => o.texto === texto)) {
        return this.continuar(barberia, estado, { horaSolicitada: texto, franja: "exacta" }, ahora);
      }
      if (estado.paso === "lista" && estado.opciones && (estado.listaDe === "servicios" || estado.listaDe === "barberos")) {
        const visibles = estado.opciones.slice((estado.pagina ?? 0) * POR_PAGINA, ((estado.pagina ?? 0) + 1) * POR_PAGINA);
        const indice = visibles.findIndex((opcion) => normalizarChat(opcion.texto.split(" — ")[0] ?? "") === texto);
        if (indice >= 0) return this.reglas(datos, barberia, estado, ahora, String(indice + 1));
      }
      if (estado.paso === "servicio" || estado.paso === "barbero") {
        const coincidencias = estado.opciones?.filter((o) => normalizarChat(o.texto.split(" — ")[0] ?? "") === texto) ?? [];
        if (coincidencias.length === 1) {
          const id = coincidencias[0]!.id;
          return this.continuar(barberia, estado, estado.paso === "servicio" ? { servicioId: id, barberoId: undefined } : { barberoId: id }, ahora);
        }
      }
      if (/^(?:ese|esa|el|la) mism[oa]$/.test(texto) && estado.paso === "servicio" && estado.memoria?.servicioId && estado.intencion) {
        return this.continuar(barberia, estado, { servicioId: estado.memoria.servicioId }, ahora);
      }
      return this.porPalabras(datos, barberia, estado, ahora) ?? this.aclarar(estado);
    };
    if (!this.d.interpretador || datos.motor === "reglas" || (!this.d.interpretador.prioritario && comando)) return local();
    if (!this.d.interpretador.prioritario && ["hora", "servicio", "barbero"].includes(estado.paso)
      && estado.opciones?.some((o) => normalizarChat(o.texto.split(" — ")[0] ?? "") === texto)) return local();
    const contexto = contextoInterpretacion(datos.texto, datos.nombre, datos.telefono, barberia, estado, ahora, datos.ajustes.funciones.servicios);
    if (!contexto?.entrada.mensaje.trim()) {
      await this.d.proteccion?.registrar(datos.barberiaId, "reglas:sin-texto", ahora).catch(() => {});
      return local();
    }
    const temas = await this.temasGuion(barberia.id).catch(() => []);
    if (temas.length) contexto.entrada.temas = temas.map((t) => minimizarTexto(t.titulo, 90));
    const r = await this.d.interpretador.interpretar(contexto.entrada, { barberiaId: datos.barberiaId, motor: datos.motor, cliente: datos.cliente })
      .catch(async () => {
        await this.d.proteccion?.registrar(datos.barberiaId, "reglas:error-interno", ahora).catch(() => {});
        return { lectura: null, motor: "reglas", fallback: "error-proveedor" } as const;
      });
    if (r.fallback === "limite") {
      // El aviso de cupo puede ser silenciado por el webhook. No crear una propuesta que el cliente no llegó a ver.
      return { ...this.aclarar(estado), motor: "reglas", fallback: "limite" };
    }
    if (!r.lectura || r.lectura.intencion === "desconocida") return { ...await local(), motor: "reglas", fallback: r.fallback };
    const { lectura } = r;
    if (!INTENCIONES_CONVERSACION.includes(lectura.intencion) || lectura.servicio !== null && !contexto.servicios[lectura.servicio - 1] ||
        lectura.barbero !== null && !contexto.barberos[lectura.barbero - 1] ||
        lectura.compararCon != null && !contexto.servicios[lectura.compararCon - 1]) {
      await this.d.proteccion?.registrar(datos.barberiaId, "reglas:sin-interpretacion", ahora).catch(() => {});
      return { ...await local(), fallback: "sin-interpretacion" };
    }
    if (lectura.intencion === "tema") {
      const tema = lectura.tema ? temas[lectura.tema - 1] : undefined;
      if (!tema) return { ...await local(), fallback: "sin-interpretacion" };
      return { estado, texto: "", temaGuion: tema.id, motor: r.motor, modelo: r.modelo, evento: "tema" };
    }
    const seleccion = {
      servicioId: lectura.servicio ? contexto.servicios[lectura.servicio - 1]?.id : undefined,
      barberoId: lectura.barbero ? contexto.barberos[lectura.barbero - 1]?.id : undefined,
      fecha: lectura.fecha ?? undefined, horaSolicitada: lectura.hora ?? undefined,
      franja: lectura.hora ? lectura.franja ?? "exacta" as const : undefined,
    };
    // Un saludo, a mitad de conversación o no, recibe la bienvenida con el enlace a la web y las opciones.
    if (lectura.intencion === "hola" && this.d.interpretador.prioritario) {
      const bienvenida = await this.reglas(datos, barberia, estado, ahora, "hola");
      if (bienvenida.vista !== "menu") return { ...bienvenida, motor: "reglas" };
      const saludo = r.saludo || (r.nombreAsistente ? `Soy ${r.nombreAsistente}, el asistente virtual de ${barberia.nombre}.` : null);
      return { ...bienvenida, motor: r.motor, modelo: r.modelo, evento: "hola",
        ...(saludo && { texto: [cortesia(lectura.introduccion, r.emojis, r.breve), saludo].filter(Boolean).join(" "), redaccionIa: true }) };
    }
    const respuesta = await this.natural(datos, barberia, estado, ahora, lectura, seleccion,
      lectura.compararCon ? contexto.servicios[lectura.compararCon - 1]?.id : undefined, contexto.servicios.length === barberia.servicios.length);
    if (lectura.preferenciaEstilo && PREFERENCIAS_ESTILO.includes(lectura.preferenciaEstilo)) {
      respuesta.estado = { ...respuesta.estado, preferenciaEstilo: lectura.preferenciaEstilo };
    }
    if (lectura.consultaAdicional && (lectura.intencion === "horarios" || lectura.intencion === "reservar")) {
      const extra = lectura.consultaAdicional === "barberos"
        ? this.consultarBarberos(datos, barberia, respuesta.estado, seleccion)
        : this.responderServicios(datos, barberia, respuesta.estado, lectura.consultaAdicional, { servicio: seleccion.servicioId });
      return { ...respuesta, texto: `${extra.texto}\n${respuesta.texto}`, estado: {
        ...respuesta.estado, intercambioCatalogo: extra.estado.intercambioCatalogo,
      }, motor: r.motor, modelo: r.modelo, evento: lectura.intencion };
    }
    if (respuesta.resumenVerificado && lectura.respuesta) {
      const texto = redactarResumenVerificado(respuesta.resumenVerificado, lectura.respuesta, respuesta.datoVerificado ?? respuesta.texto);
      if (texto) return { ...respuesta, texto, motor: r.motor, modelo: r.modelo, evento: lectura.intencion, redaccionIa: true };
    }
    if (lectura.respuesta && !respuesta.redaccionIa &&
      (respuesta.resumenVerificado || respuesta.estado.intercambioCatalogo !== estado.intercambioCatalogo)) {
      await this.d.proteccion?.registrar(datos.barberiaId, "reglas:redaccion-no-fundamentada", ahora).catch(() => {});
    }
    const introduccion = respuesta.redaccionIa ? "" : cortesia(lectura.introduccion, r.emojis, r.breve);
    return { ...respuesta, texto: introduccion ? `${introduccion} ${respuesta.texto}` : respuesta.texto, motor: r.motor, modelo: r.modelo, evento: lectura.intencion };
  }

  private async natural(
    datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date,
    lectura: LecturaConversacion, seleccion: Pick<EstadoConversacion, "servicioId" | "barberoId" | "fecha" | "horaSolicitada" | "franja">,
    compararCon?: string, catalogoCompleto = true,
  ): Promise<RespuestaConversacion> {
    if (lectura.intencion === "horarios" || (lectura.intencion === "alternativas" && lectura.agenda)) {
      return this.consultarAgenda(datos, barberia, estado, ahora, lectura, seleccion, false);
    }
    switch (lectura.intencion) {
      case "servicios": case "alternativas": case "precio": case "mas_barato": case "comparar": case "consultar_servicio":
      case "recomendar": case "recomendar_reserva":
        return this.responderServicios(datos, barberia, estado, lectura.intencion, {
          servicio: seleccion.servicioId, compararCon, presupuesto: lectura.presupuesto ?? undefined, catalogoCompleto,
        }, lectura.respuesta);
      case "otro_barbero":
        return this.reglas(datos, barberia, estado, ahora, "otro_barbero");
      case "cancelar": {
        if (!datos.ajustes.funciones.cancelaciones) return this.reglas(datos, barberia, estado, ahora, "cancelar");
        return this.cancelables(datos, barberia, ahora, seleccion);
      }
      case "reprogramar":
        return this.elegirReprogramacion(datos, barberia, ahora, seleccion);
      case "reservar":
      case "continuar": {
        const opcion = lectura.opcionAgenda ? estado.agenda?.opciones[lectura.opcionAgenda - 1] : undefined;
        if (opcion && lectura.intencion === "reservar" && datos.ajustes.funciones.reservas &&
          (!seleccion.servicioId || seleccion.servicioId === opcion.servicioId) &&
          (!seleccion.barberoId || seleccion.barberoId === opcion.barberoId) && (!seleccion.fecha || seleccion.fecha === opcion.fecha)) {
          return this.elegirAgenda(barberia, { ...estado, intencion: "reservar", reservaId: undefined, inicioAnterior: undefined }, ahora, opcion);
        }
        const intencion = lectura.intencion === "continuar"
          ? estado.intencion
          : lectura.intencion;
        if (!intencion) return seleccion.fecha || seleccion.horaSolicitada || seleccion.barberoId || lectura.agenda
          ? this.consultarAgenda(datos, barberia, estado, ahora, lectura, seleccion, false) : this.aclarar(estado);
        if (intencion === "horarios") return this.consultarAgenda(datos, barberia, estado, ahora, lectura, seleccion, false);
        if (!datos.ajustes.funciones.reservas) return { estado, texto: "Esa opción no está habilitada por chat." };
        // Una interpretación jamás confirma, aunque el mensaje original use la palabra «confirmar».
        const siguiente = Object.fromEntries(Object.entries(seleccion).filter(([, valor]) => valor !== undefined));
        const recordado = estado.memoria?.servicioId;
        if (recordado && !seleccion.servicioId && estado.paso === "servicio" && /^(?:ese|el) mismo$/.test(normalizarChat(datos.texto))) {
          siguiente.servicioId = recordado;
        }
        // Una solicitud nueva no hereda una confirmación pendiente ni un horario elegido de otro turno.
        const base = lectura.intencion === "continuar" || estado.intencion === intencion ? estado
          : estado.intencion === "horarios" && intencion === "reservar"
            ? { ...MENU, fecha: estado.agenda?.fecha, barberoId: estado.agenda?.barberoId, servicioId: estado.agenda?.servicioId } : MENU;
        if (intencion === "reprogramar") {
          if (!base.reservaId) return this.aclarar(estado);
          if (lectura.agenda) {
            return this.consultarAgenda(datos, barberia, { ...base, ...siguiente, intencion }, ahora,
              { ...lectura, equipo: "solo", servicioEconomico: false }, { ...seleccion, servicioId: base.servicioId, barberoId: base.barberoId }, true);
          }
          return this.continuar(barberia, base, { fecha: seleccion.fecha ?? base.fecha, horaSolicitada: seleccion.horaSolicitada, franja: seleccion.franja }, ahora);
        }
        const combinado = { ...base, ...siguiente, intencion };
        if (lectura.agenda || lectura.equipo === "cualquiera" || lectura.servicioEconomico || lectura.horaCualquiera || lectura.fechaEstricta ||
          (combinado.fecha && (!combinado.barberoId || !combinado.servicioId))) {
          return this.consultarAgenda(datos, barberia, combinado, ahora, lectura, seleccion, true);
        }
        return this.continuar(barberia, { ...base, intencion }, siguiente, ahora);
      }
      case "barberos":
        return this.consultarBarberos(datos, barberia, estado, seleccion);
      case "hola": case "mis_citas": case "web": case "equipo":
        return this.reglas(datos, barberia, estado, ahora, lectura.intencion);
      default:
        return { estado, texto: "Puedo ayudarte con servicios, horarios y tus citas." };
    }
  }

  private async consultarAgenda(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date,
    lectura: Pick<LecturaConversacion, "agenda" | "equipo" | "hasta" | "servicioEconomico" | "horaCualquiera" | "fechaEstricta">,
    seleccion: SeleccionConversacion, reservar: boolean): Promise<RespuestaConversacion> {
    if (!datos.ajustes.funciones[reservar ? "reservas" : "horarios"]) return { estado, texto: "Esa opción no está habilitada por chat." };
    const previa = estado.agenda;
    const barberoId = lectura.equipo === "cualquiera" ? undefined : seleccion.barberoId ?? estado.barberoId ?? previa?.barberoId;
    const economico = lectura.servicioEconomico && !seleccion.servicioId
      ? barberia.servicios.filter((s) => !barberoId || barberia.barberos.some((b) => b.id === barberoId && b.servicioIds.includes(s.id)))
        .sort((a, b) => a.precioCentavos - b.precioCentavos)[0]?.id : undefined;
    const fecha = seleccion.fecha ?? (reservar ? estado.fecha : previa?.fecha ?? estado.fecha);
    const alcance = lectura.agenda ?? (fecha ? "dia" : "proximos");
    const usaFechaPrevia = alcance === "dia";
    const consulta: ConsultaAgendaChat = {
      alcance, equipo: lectura.equipo ?? (seleccion.barberoId ? "preferido" : previa?.equipo ?? "preferido"),
      barberoId, servicioId: seleccion.servicioId ?? economico ?? estado.servicioId ?? previa?.servicioId,
      fecha: seleccion.fecha ?? (usaFechaPrevia ? fecha : undefined), hasta: lectura.hasta ?? undefined,
      fechaEstricta: usaFechaPrevia ? lectura.fechaEstricta ?? (fecha === previa?.fecha ? previa?.fechaEstricta : undefined) : undefined,
      hora: lectura.horaCualquiera ? undefined : seleccion.horaSolicitada ?? estado.horaSolicitada ?? previa?.hora,
      franja: lectura.horaCualquiera ? undefined : seleccion.franja ?? estado.franja ?? previa?.franja,
      opciones: [], yaMostrados: alcance === "alternativas" ? previa?.yaMostrados : undefined,
      fechasMostradas: alcance === "alternativas" ? previa?.fechasMostradas : undefined,
    };
    try {
      const r = await this.buscarAgenda(barberia, consulta, ahora);
      const preferenciaVigente = !barberoId || consulta.equipo === "cualquiera" || r.opciones[0]?.barberoId === barberoId;
      const eligioTurno = reservar && consulta.servicioId && preferenciaVigente && r.opciones[0] &&
        (alcance === "primero" && !r.parcial || consulta.hora && consulta.franja === "exacta" && !r.alternativa && !!consulta.fecha && !!barberoId);
      const agenda = { ...consulta, opciones: r.opciones,
        yaMostrados: [...(consulta.yaMostrados ?? []), ...r.opciones.map(claveHorario)].slice(-24),
        fechasMostradas: [...new Set([...(consulta.fechasMostradas ?? []), ...r.opciones.map((h) => h.fecha)])].slice(-14) };
      if (eligioTurno) return this.representarHorario(barberia, { ...estado, agenda }, r.opciones[0]!);
      const siguiente: EstadoConversacion = reservar ? { ...estado, agenda, intencion: estado.intencion === "reprogramar" ? "reprogramar" : "reservar", servicioId: consulta.servicioId,
        barberoId, fecha: consulta.fecha, horaSolicitada: consulta.hora, franja: consulta.franja, inicio: undefined, paso: "hora", opciones: [] }
        : estado.intencion === "reservar" || estado.intencion === "reprogramar" || requiereConfirmacion(estado.paso)
          ? { ...estado, agenda } : { ...estado, agenda, intencion: "horarios", listaDe: "horarios", paso: "lista", opciones: [] };
      if (!r.opciones.length) {
        const alcanceTexto = r.desde === r.hasta ? `el ${r.desde}` : `del ${r.desde} al ${r.hasta}`;
        return { estado: siguiente, texto: r.parcial ? "No encontré cupos entre los primeros barberos consultados. ¿Quieres buscar con alguien en particular?"
          : `No encontré ${alcance === "alternativas" ? "otros " : ""}cupos ${alcanceTexto}${consulta.hora ? " en esa franja" : ""}.` };
      }
      const opciones = this.describirAgenda(barberia, r.opciones, !consulta.servicioId);
      const nombreSolicitado = barberia.barberos.find((b) => b.id === barberoId)?.nombre;
      const intro = r.alternativa && r.comproboDia
        ? `No encontré cupos${nombreSolicitado ? ` con ${nombreSolicitado}` : ""} el ${r.desde}. `
        : r.alternativa && nombreSolicitado ? `No encontré cupos con ${nombreSolicitado} en ese rango. ` : "";
      if (intro || r.parcial || reservar) return { estado: siguiente,
        texto: `${intro}Encontré ${opciones}.${r.parcial ? " Consulté parte del equipo." : ""}${reservar ? " ¿Cuál te sirve?" : ""}` };
      return { estado: siguiente, resumenVerificado: "agenda", datoVerificado: opciones, texto: `Encontré ${opciones}.` };
    } catch (error) {
      if (!(error instanceof ErrorValidacion)) throw error;
      return { estado, texto: "Puedo buscar desde hoy hasta los próximos 90 días. ¿Qué rango quieres consultar?" };
    }
  }

  private consultarBarberos(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, seleccion: SeleccionConversacion = {}) {
    if (!datos.ajustes.funciones.barberos) return { estado, texto: "La lista del equipo no está habilitada por chat." };
    const servicio = barberia.servicios.find((s) => s.id === seleccion.servicioId);
    const barbero = barberia.barberos.find((b) => b.id === seleccion.barberoId);
    if (barbero && servicio) {
      return { estado, texto: barbero.servicioIds.includes(servicio.id)
        ? `${barbero.nombre} sí realiza ${servicio.nombre}.` : `${barbero.nombre} no realiza ${servicio.nombre}.` };
    }
    if (barbero) {
      const servicios = barberia.servicios.filter((s) => barbero.servicioIds.includes(s.id)).map((s) => s.nombre);
      const especialidad = barbero.especialidad ? ` Su especialidad registrada es ${barbero.especialidad}.` : "";
      return { estado, texto: servicios.length ? `${barbero.nombre} realiza ${listaNatural.format(servicios)}.${especialidad}` : `${barbero.nombre} no tiene servicios activos asignados.${especialidad}` };
    }
    const compatibles = barberia.barberos.filter((b) => !servicio || b.servicioIds.includes(servicio.id));
    const respuesta = mostrar("lista", compatibles.map((b) => ({ id: b.id, texto: b.nombre })),
      servicio ? `Para ${servicio.nombre} puedes atenderte con` : "Puedes atenderte con", { ...estado, listaDe: "barberos" });
    return estado.intencion || estado.reservaId ? { ...respuesta, estado } : respuesta;
  }

  private buscarAgenda(barberia: BarberiaPublicaDto, consulta: ConsultaAgendaChat, ahora: Date, alternativasDia = true, omitirDia = false) {
    const buscar = () => this.agenda.ejecutar(barberia, consulta, ahora, alternativasDia, omitirDia);
    return this.d.medicion ? this.d.medicion.medir("agenda", buscar) : buscar();
  }

  private describirAgenda(barberia: BarberiaPublicaDto, horarios: HorarioChat[], mostrarServicio: boolean) {
    return listaNatural.format(horarios.map((h) => {
      const barbero = barberia.barberos.find((b) => b.id === h.barberoId)!;
      const servicio = barberia.servicios.find((s) => s.id === h.servicioId)!;
      return `${h.fecha} a las ${h.hora} con ${barbero.nombre}${mostrarServicio ? ` para ${servicio.nombre}` : ""}`;
    }));
  }

  private representarHorario(barberia: BarberiaPublicaDto, estado: EstadoConversacion, horario: HorarioChat) {
    const { servicioId, barberoId, fecha, hora, inicio } = horario;
    return this.proponerReserva(barberia, { ...estado, intencion: estado.intencion === "reprogramar" ? "reprogramar" : "reservar",
      servicioId, barberoId, fecha, franja: "exacta" }, { id: inicio, texto: hora });
  }

  private async elegirAgenda(barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date, horario: HorarioChat) {
    const { servicioId, barberoId, fecha, hora } = horario;
    if (estado.intencion === "reprogramar" && (estado.servicioId !== servicioId || estado.barberoId !== barberoId)) return this.aclarar(estado);
    const { opciones } = await this.buscarAgenda(barberia, {
      servicioId, barberoId, fecha, hora, franja: "exacta", alcance: "dia", equipo: "solo", opciones: [],
    }, ahora, false);
    if (!opciones.some((o) => o.inicio === horario.inicio)) {
      return { estado: { ...estado, inicio: undefined, paso: "hora" as const }, texto: "Ese turno ya no está disponible. Puedo buscar otros." };
    }
    return this.representarHorario(barberia, estado, horario);
  }

  private async continuar(barberia: BarberiaPublicaDto, estado: EstadoConversacion, cambios: Partial<EstadoConversacion>, ahora: Date): Promise<RespuestaConversacion> {
    const siguiente = { ...estado, ...cambios, inicio: undefined };
    if (!siguiente.servicioId || !barberia.servicios.some((s) => s.id === siguiente.servicioId)) {
      return mostrar("servicio", this.servicios(barberia), "¿Qué servicio quieres?", { ...siguiente, paso: "servicio",
        servicioId: undefined, barberoId: barberia.barberos.some((b) => b.id === siguiente.barberoId) ? siguiente.barberoId : undefined, opciones: [] });
    }
    const barberos = barberia.barberos.filter((b) => b.servicioIds.includes(siguiente.servicioId!));
    if (!barberos.some((b) => b.id === siguiente.barberoId)) {
      return mostrar("barbero", barberos.map((b) => ({ id: b.id, texto: b.nombre })), "¿Con qué barbero?", { ...siguiente, barberoId: undefined });
    }
    if (!siguiente.fecha) return { estado: { ...siguiente, paso: "fecha", opciones: [] }, texto: "¿Para qué día? Puedes decir «mañana» o indicar la fecha." };
    return this.horarios(barberia, siguiente, siguiente.fecha, ahora);
  }

  /**
   * Sin IA (o cuando la IA no entendió), entiende lo que el cliente escribe con sus palabras:
   * el nombre de un servicio o de un barbero, aunque sea parcial, y pedidos como «quiero reservar».
   */
  private porPalabras(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date): Promise<RespuestaConversacion> | null {
    if (requiereConfirmacion(estado.paso)) return null;
    const palabras = palabrasClave(datos.texto);
    const coincide = (nombre: string) => {
      const n = normalizarChat(nombre);
      return palabras.some((p) => n.split(/[^a-z0-9ñ]+/).some((w) => w === p || (p.length >= 4 && w.startsWith(p))));
    };
    if (estado.paso === "barbero" && estado.opciones?.length) {
      const barberos = estado.opciones.filter((o) => coincide(o.texto));
      if (barberos.length === 1) return this.continuar(barberia, estado, { barberoId: barberos[0]!.id }, ahora);
    }
    const comando = intencionPorPalabras(datos.texto);
    const servicios = datos.ajustes.funciones.servicios || datos.ajustes.funciones.reservas ? barberia.servicios.filter((s) => coincide(s.nombre)) : [];
    const diaNatural = /\b(pasado manana|manana|hoy|el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo))\b/.exec(normalizarChat(datos.texto))?.[1];
    const fecha = diaNatural && fechaDeChat(diaNatural, fechaLocal(ahora, barberia.zonaHoraria));
    if (comando === "horarios" && (fecha || servicios.length === 1)) {
      return this.consultarAgenda(datos, barberia, estado, ahora, { agenda: fecha ? "dia" : "proximos" },
        { fecha: fecha || undefined, servicioId: servicios.length === 1 ? servicios[0]!.id : undefined }, false);
    }
    if (comando === "cancelar" && datos.ajustes.funciones.cancelaciones && fecha) {
      return this.cancelables(datos, barberia, ahora, { fecha, servicioId: servicios.length === 1 ? servicios[0]!.id : undefined });
    }
    if (servicios.length && (!comando || comando === "reservar" || comando === "servicios")) {
      if (comando === "servicios" || !datos.ajustes.funciones.reservas ||
        (!comando && !estado.intencion && datos.ajustes.funciones.servicios)) {
        if (servicios.length > 1) return Promise.resolve(this.responderServicios(datos, barberia, estado, "servicios"));
        return Promise.resolve(this.responderServicios(datos, barberia, estado, "precio", { servicio: servicios[0]!.id }));
      }
      const base: EstadoConversacion = estado.intencion === "reservar" || estado.intencion === "reprogramar" ? estado : { ...MENU, intencion: "reservar" };
      if (base.intencion === "reprogramar") return this.continuar(barberia, base, {}, ahora);
      if (fecha && servicios.length === 1) return this.consultarAgenda(datos, barberia, base, ahora, { agenda: "dia" },
        { servicioId: servicios[0]!.id, fecha }, true);
      if (servicios.length === 1) return this.continuar(barberia, base, { servicioId: servicios[0]!.id, barberoId: undefined }, ahora);
      return Promise.resolve(mostrar("servicio", servicios.map((s) => ({ id: s.id, texto: `${s.nombre} — ${s.precioTexto} · ${s.duracionMin} min` })),
        "Tenemos", { ...base, paso: "servicio" }));
    }
    return comando ? this.reglas(datos, barberia, estado, ahora, comando) : null;
  }

  private aclarar(estado: EstadoConversacion, saludo = false): RespuestaConversacion {
    const preguntas: Partial<Record<EstadoConversacion["paso"], string>> = {
      servicio: "¿Qué servicio te interesa?", barbero: "¿Con qué barbero prefieres atenderte?",
      fecha: "¿Qué día te queda bien?", hora: "¿Cuál de esos horarios te sirve?",
      confirmar: "¿Confirmas la reserva que te propuse?", "confirmar-cita": "¿Quieres confirmar la cita registrada?",
      "confirmar-cancelacion": "¿Confirmas que quieres cancelar esa cita?",
      "confirmar-reprogramacion": "¿Confirmas el cambio de horario?",
      cancelar: "¿Cuál de tus citas quieres cancelar?", "elegir-reprogramacion": "¿Cuál de tus citas quieres mover?",
    };
    return { estado, aclaracion: !saludo, texto: preguntas[estado.paso] ?? (saludo ? "¿En qué te puedo ayudar?" : "¿Buscas un corte, un horario o ayuda con una cita?") };
  }

  private responderServicios(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion,
    intencion: IntencionCatalogo, entidades: Parameters<typeof fundamentarCatalogo>[3] = {}, propuesta?: string | null): RespuestaConversacion {
    if (!datos.ajustes.funciones.servicios) return { estado, texto: "El catálogo no está habilitado por chat." };
    const seguirReserva = intencion === "recomendar_reserva" && datos.ajustes.funciones.reservas && !estado.intencion && !estado.reservaId;
    let siguiente: EstadoConversacion = seguirReserva
      ? { ...estado, paso: "servicio", intencion: "reservar", inicio: undefined, opciones: [] } : estado;
    const hecho = fundamentarCatalogo(barberia.servicios, estado, intencion, entidades, datos.texto);
    if (hecho.respuesta === "catalogo" && !estado.intencion && !estado.reservaId) {
      siguiente = { ...estado, paso: "lista", listaDe: "servicios", opciones: this.servicios(barberia), pagina: 0 };
    }
    const texto = redactarHechoCatalogo(hecho.respuesta, propuesta, hecho.dato)
      ?? (hecho.respuesta === "catalogo" && barberia.servicios.length === 1 ? redactarHechoCatalogo("unico", propuesta, hecho.dato) : null);
    const servicio = hecho.vistos.length === 1 ? hecho.foco : undefined;
    const fichaServicio = servicio && {
      id: servicio.id, nombre: servicio.nombre,
      imagenUrl: servicio.media?.tipo === "foto" ? servicio.media.url : servicio.media?.portadaUrl ?? null,
    };
    const tocablesFicha = servicio ? [
      ...(datos.ajustes.funciones.reservas && !estado.reservaId
        ? [{ id: `s:reservar:${servicio.id}`, titulo: this.d.reservaEnChat ? "Reservar servicio" : "Reservar en la web" }] : []),
      ...(datos.ajustes.funciones.horarios ? [{ id: `s:horarios:${servicio.id}`, titulo: "Ver horarios" }] : []),
    ] : undefined;
    const descripcion = servicio?.descripcion && redactarCredenciales(servicio.descripcion).trim().slice(0, 350);
    return {
      estado: { ...siguiente, intercambioCatalogo: hecho.intercambio, fichaServicioId: fichaServicio?.id,
        ...(hecho.foco && { memoria: { ...siguiente.memoria, servicioId: hecho.foco.id } }) },
      texto: [texto ?? hecho.base, servicio && (texto || intencion !== "precio") && hecho.respuesta !== "catalogo"
        && `Duración: ${servicio.duracionMin} min.`, descripcion].filter(Boolean).join("\n"),
      ...(texto && { redaccionIa: true }), fichaServicio, tocables: tocablesFicha,
    };
  }

  /**
   * Web primero: convierte un paso de la reserva en el enlace a la página, con lo que el cliente ya eligió.
   * Muestra las horas libres para que sepa qué hay (si aún no las buscó y ya se sabe el servicio, las
   * busca), pero la hora se elige y se confirma en la web.
   */
  private async haciaLaWeb(datos: DatosConversacion, barberia: BarberiaPublicaDto, respuesta: RespuestaConversacion, ahora: Date): Promise<RespuestaConversacion> {
    const e = respuesta.estado;
    const servicioId = e.servicioId ?? e.memoria?.servicioId ?? e.agenda?.opciones[0]?.servicioId;
    const barberoId = e.barberoId ?? e.memoria?.barberoId;
    let libres = e.agenda?.opciones ?? [];
    if (!libres.length && e.paso !== "hora" && servicioId && datos.ajustes.funciones.horarios) {
      const busqueda = await this.consultarAgenda(datos, barberia, MENU, ahora, { agenda: "proximos", equipo: barberoId ? "preferido" : "cualquiera",
        horaCualquiera: true }, { servicioId, ...(barberoId && { barberoId }) }, false).catch(() => null);
      libres = busqueda?.estado.agenda?.opciones ?? [];
    }
    const nombre = (id?: string) => barberia.barberos.find((b) => b.id === id)?.nombre;
    const horas = libres.length
      ? libres.slice(0, 4).map((h) => `• ${h.hora} · ${h.fecha}${nombre(h.barberoId) ? ` con ${nombre(h.barberoId)}` : ""}`)
      : e.paso === "hora" ? (e.opciones ?? []).slice(0, 4).map((o) => `• ${o.texto}`) : [];
    const servicio = barberia.servicios.find((s) => s.id === servicioId);
    const barbero = nombre(barberoId);
    const eleccion = [servicio && `*${servicio.nombre}*`, barbero && `con *${barbero}*`].filter(Boolean).join(" ");
    const cuerpo = [
      horas.length ? `Estos son los horarios libres${barbero ? ` de ${barbero}` : ""}:\n${horas.join("\n")}` : null,
      eleccion ? `Ya te dejé ${eleccion} elegido. Solo ${horas.length ? "toca la hora" : "elige la hora"} en nuestra página y confirma.`
        : horas.length ? "Elige la tuya en nuestra página y queda reservada al instante."
        : "Elige servicio, barbero y hora en nuestra página. Toma menos de un minuto.",
    ].filter(Boolean).join("\n\n");
    return { ...respuesta, estado: { ...MENU, memoria: e.memoria, ...(e.iniciada !== undefined && { iniciada: e.iniciada }) },
      texto: cuerpo, tocables: undefined, aclaracion: false, resumenVerificado: undefined, abrirWeb: true,
      web: { ...(servicioId && { servicioId }), ...(barberoId && { barberoId }), cuerpo,
        boton: barbero && `Reservar con ${barbero}`.length <= 20 ? `Reservar con ${barbero}` : "Elegir mi hora" } };
  }

  private accionFicha(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion,
    ahora: Date, servicioId: string, reservar: boolean) {
    if (reservar && estado.reservaId) return { estado, texto: "No puedo iniciar una cita nueva desde esa opción." };
    if (reservar && !this.d.reservaEnChat) {
      const servicio = barberia.servicios.find((s) => s.id === servicioId);
      return { estado: MENU, texto: "", abrirWeb: true, web: { servicioId,
        cuerpo: `Te dejé *${servicio?.nombre ?? "ese servicio"}* elegido. Solo falta elegir barbero y hora en nuestra página.`, boton: "Reservar este" } };
    }
    return this.consultarAgenda(datos, barberia, reservar ? MENU : estado, ahora,
      { agenda: "proximos", equipo: "cualquiera", horaCualquiera: true }, { servicioId }, reservar);
  }

  private async reglas(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date, comando: string): Promise<RespuestaConversacion> {
    const f = datos.ajustes.funciones;
    switch (comando) {
      case "menu": return { ...menu(datos, barberia.nombre), estado, vista: "menu" };
      case "rechazar": return { estado: estado.paso === "confirmar" || estado.paso === "confirmar-reprogramacion"
        ? { ...estado, paso: "hora", inicio: undefined, horaSolicitada: undefined, franja: undefined, opciones: [], agenda: undefined }
        : MENU, texto: "De acuerdo, no haré ese cambio." };
      // Web primero: el primer saludo, o uno después de una pausa, muestra la bienvenida (con foto y «Reservar
      // en la web» si la barbería usa botones). En plena conversación, un «hola» solo recibe una pregunta corta.
      case "hola": return estado.iniciada && enConversacion(estado, datos.recibidoEn ?? ahora)
        ? { ...this.aclarar(estado), aclaracion: false }
        : { estado: { ...MENU, memoria: estado.memoria, iniciada: true }, vista: "menu",
        texto: `${datos.ajustes.bienvenida.trim() || `¡Buenas! Te damos la bienvenida a ${barberia.nombre}.`} ${this.aclarar(MENU, true).texto}` };
      case "web": return { estado, texto: "Continúa la reserva en la web.", abrirWeb: true };
      case "equipo": return { estado, texto: barberia.direccion
        ? `Puedes hablar con el equipo de ${barberia.nombre} en ${barberia.direccion}.`
        : `Puedes consultar cómo contactar al equipo en la ficha de ${barberia.nombre}.` };
      case "servicios": case "precio": case "recomendar": case "recomendar_reserva": return this.responderServicios(datos, barberia, estado, comando);
      case "barberos": return this.consultarBarberos(datos, barberia, estado);
      case "otro_barbero": {
        if (!estado.intencion || !estado.servicioId || estado.intencion === "reprogramar") return this.aclarar(estado);
        if (!barberia.servicios.some((s) => s.id === estado.servicioId)) return this.continuar(barberia, estado, {}, ahora);
        const barberos = barberia.barberos.filter((b) => b.id !== estado.barberoId && b.servicioIds.includes(estado.servicioId!));
        if (estado.barberoId && barberos.length === 1) {
          const elegido = barberos[0]!;
          const respuesta = await this.continuar(barberia, estado, { barberoId: elegido.id }, ahora);
          return respuesta.resumenVerificado === "horarios" ? { ...respuesta, texto: `Con ${elegido.nombre}. ${respuesta.texto}` } : respuesta;
        }
        return barberos.length ? mostrar("barbero", barberos.map((b) => ({ id: b.id, texto: b.nombre })), "También puedes elegir a",
          { ...estado, inicio: undefined, barberoId: undefined, intencion: estado.intencion }) : { estado, texto: "No hay otro barbero para ese servicio." };
      }
      case "horarios": return this.consultarAgenda(datos, barberia, estado, ahora, {}, {}, false);
      case "reservar": return (comando === "reservar" ? f.reservas : f.horarios)
        ? this.continuar(barberia, estado.intencion === comando ? estado : { ...MENU, intencion: comando }, {}, ahora)
        : { estado, texto: "Esa opción no está habilitada por chat." };
      case "cancelar": return f.cancelaciones ? this.cancelables(datos, barberia, ahora) : { estado, texto: "La cancelación no está habilitada por chat." };
      case "cancelar-todas": return f.cancelaciones ? this.cancelables(datos, barberia, ahora, undefined, true)
        : { estado, texto: "La cancelación no está habilitada por chat." };
      case "reprogramar": return this.elegirReprogramacion(datos, barberia, ahora);
      case "mis_citas": {
        const hoy = fechaLocal(ahora, barberia.zonaHoraria);
        const dias = new Set(fechasDeConsulta(normalizarFrase(datos.texto), hoy, diaSemana(hoy)));
        const citas = (await this.d.listar(datos.barberiaId, datos.telefono, ahora))
          .filter((c) => !dias.size || dias.has(fechaLocal(c.inicio, barberia.zonaHoraria)));
        // Con citas, los botones para hacer algo con ellas (solo las funciones activas por chat).
        const acciones = citas.length ? [
          ...(f.cancelaciones ? [{ id: "m:cancelar", titulo: "Cancelar una cita" }] : []),
          ...(f.reservas ? [{ id: "m:reprogramar", titulo: "Cambiar de hora" }] : []),
        ] : f.horarios ? [{ id: "m:horarios", titulo: "Ver horarios libres" }] : [];
        const texto = citas.length ? `Tus citas:\n${citas.slice(0, 8).map((cita) => `• ${this.etiquetaCita(cita, barberia.zonaHoraria)}`).join("\n")}`
          : dias.size ? "No tienes citas para los días que pediste." : "No tienes citas próximas.";
        return { estado, evento: "mis_citas", resumenVerificado: "citas", texto, ...(acciones.length && { tocables: acciones }) };
      }
    }
    if (((estado.intencion === "reservar" || estado.intencion === "reprogramar") && !f.reservas) || (estado.intencion === "horarios" && !f.horarios) ||
        (estado.paso.includes("cancel") && !f.cancelaciones)) return { estado, texto: "Esa opción ya no está habilitada por chat." };
    const pagina = estado.pagina ?? 0;
    if (estado.opciones && comando === "mas" && (pagina + 1) * POR_PAGINA < estado.opciones.length) {
      return opciones({ ...estado, pagina: pagina + 1 }, "Más opciones:");
    }
    if (estado.opciones && comando === "anterior" && pagina > 0) return opciones({ ...estado, pagina: pagina - 1 }, "Opciones:");
    if (estado.opciones?.length && comando === "numerar") return opciones(estado, "Opciones:", true);
    const indice = /^[1-8]$/.test(comando) ? Number(comando) - 1 : -1;
    const seleccion = indice >= 0 && indice < POR_PAGINA ? estado.opciones?.[pagina * POR_PAGINA + indice] : undefined;
    const sugerido = estado.agenda?.opciones[indice];
    if (!seleccion && sugerido && f.reservas && (estado.intencion === "horarios" || !estado.intencion || estado.paso === "hora")) {
      return this.elegirAgenda(barberia, estado, ahora, sugerido);
    }
    if (estado.intencion === "horarios" && /^\d{4}-\d\d-\d\d$/.test(comando)) {
      return this.consultarAgenda(datos, barberia, estado, ahora, { agenda: "dia" }, { fecha: comando }, false);
    }
    if (estado.intencion && /^\d{4}-\d\d-\d\d$/.test(comando)) return this.continuar(barberia, estado, { fecha: comando }, ahora);
    switch (estado.paso) {
      case "servicio": {
        if (!seleccion) return this.aclarar(estado);
        return this.continuar(barberia, estado, { servicioId: seleccion.id }, ahora);
      }
      case "barbero":
        return seleccion ? this.continuar(barberia, estado, { barberoId: seleccion.id }, ahora)
          : this.aclarar(estado);
      case "fecha":
        return this.horarios(barberia, estado, comando, ahora);
      case "hora":
        if (!seleccion) return this.aclarar(estado);
        return this.continuar(barberia, estado, { horaSolicitada: seleccion.texto, franja: "exacta" }, ahora);
      case "confirmar":
        return comando === "confirmar" ? this.crear(datos, barberia, estado, ahora) : this.aclarar(estado);
      case "confirmar-cita":
        return comando === "confirmar cita" ? this.gestionar(datos, estado, "confirmar") : this.aclarar(estado);
      case "cancelar":
        if (!seleccion) return this.aclarar(estado);
        return this.proponerCancelacion(seleccion);
      case "confirmar-cancelacion":
        return comando === "confirmar" ? this.gestionar(datos, estado, "cancelar") : this.aclarar(estado);
      case "elegir-reprogramacion":
        return seleccion ? this.prepararReprogramacion(datos, barberia, estado, seleccion.id, ahora)
          : this.aclarar(estado);
      case "confirmar-reprogramacion":
        return comando === "confirmar" ? this.confirmarReprogramacion(datos, estado)
          : { estado, texto: "Responde «sí» para mover la cita o «no» para conservarla." };
      case "lista":
        if (seleccion && estado.listaDe === "servicios" && f.servicios) return this.responderServicios(datos, barberia, estado, "precio", { servicio: seleccion.id });
        if (seleccion && estado.listaDe === "barberos" && f.barberos) return this.consultarBarberos(datos, barberia, estado, { barberoId: seleccion.id });
        if (seleccion && estado.listaDe === "horarios" && f.reservas) {
          return this.continuar(barberia, { ...estado, intencion: "reservar" }, { horaSolicitada: seleccion.texto, franja: "exacta" }, ahora);
        }
        return this.aclarar(estado);
      default:
        return this.aclarar(estado);
    }
  }

  private servicios(barberia: BarberiaPublicaDto) {
    return barberia.servicios.map((s) => ({ id: s.id, texto: `${s.nombre} — ${s.precioTexto} · ${s.duracionMin} min` }));
  }

  private async horarios(barberia: BarberiaPublicaDto, estado: EstadoConversacion, fecha: string, ahora: Date): Promise<RespuestaConversacion> {
    const { barberoId, servicioId } = estado;
    if (!barberoId || !servicioId) return this.aclarar(estado);
    try { leerFecha(fecha); } catch (error) {
      if (!(error instanceof ErrorValidacion)) throw error;
      return { estado: { ...estado, paso: "fecha", fecha: undefined, inicio: undefined }, texto: "Envía una fecha válida, por ejemplo «mañana» o AAAA-MM-DD." };
    }
    const hoy = fechaLocal(ahora, barberia.zonaHoraria);
    if (fecha < hoy || fecha > sumarDias(hoy, 90)) return { estado: { ...estado, paso: "fecha", fecha: undefined, inicio: undefined }, texto: "Elige una fecha entre hoy y los siguientes 90 días." };
    try {
      const r = await this.d.disponibilidad.ejecutar({ barberiaId: barberia.id, barberoId, servicioId, fecha });
      const hora = estado.horaSolicitada;
      const rango = hora && (estado.franja === "desde" || estado.franja === "hasta");
      const lista = r.horarios.filter((h) => h.disponible &&
        (!hora || !rango || (estado.franja === "desde" ? h.hora > hora : h.hora < hora)))
        .map((h) => ({ id: h.inicio, texto: h.hora }));
      if (!lista.length) {
        const consulta: ConsultaAgendaChat = { alcance: "dia", equipo: estado.intencion === "reprogramar" ? "solo" : "preferido",
          fecha, hora, franja: estado.franja, barberoId, servicioId, opciones: [] };
        const alternativas = await this.buscarAgenda(barberia, consulta, ahora, true, true);
        return { estado: { ...estado, fecha, inicio: undefined, paso: "hora", opciones: [],
          agenda: { ...consulta, opciones: alternativas.opciones, yaMostrados: alternativas.opciones.map(claveHorario),
            fechasMostradas: [...new Set(alternativas.opciones.map((h) => h.fecha))] } },
        texto: alternativas.opciones.length
          ? `No encontré cupos en el horario pedido. Encontré ${this.describirAgenda(barberia, alternativas.opciones, false)}.`
          : `No encontré cupos para esa búsqueda hasta el ${alternativas.hasta}.` };
      }
      const solicitada = lista.find((o) => o.texto === estado.horaSolicitada);
      if (solicitada && estado.intencion !== "horarios") return this.proponerReserva(barberia, { ...estado, fecha }, solicitada);
      const titulo = estado.horaSolicitada && !rango
        ? `${solicitada ? `Sí, las ${solicitada.texto} están libres.` : `Las ${estado.horaSolicitada} no están disponibles.`}\nHorarios libres el ${fecha}:`
        : `Horarios libres el ${fecha}:`;
      return { ...mostrar(estado.intencion === "horarios" ? "lista" : "hora", lista.slice(0, 3), titulo,
        { ...estado, fecha, listaDe: "horarios", horaSolicitada: rango ? hora : undefined, franja: rango ? estado.franja : undefined }),
        resumenVerificado: "horarios" };
    } catch (error) {
      if (!(error instanceof ErrorNoEncontrado)) throw error;
      return { estado: { ...estado, paso: "servicio", servicioId: undefined, barberoId: undefined, inicio: undefined, opciones: [] },
        texto: "Esa combinación ya no está disponible. ¿Qué otro servicio te interesa?" };
    }
  }

  private proponerReserva(barberia: BarberiaPublicaDto, estado: EstadoConversacion, horario: OpcionConversacion): RespuestaConversacion {
    const servicio = barberia.servicios.find((s) => s.id === estado.servicioId);
    const barbero = barberia.barberos.find((b) => b.id === estado.barberoId);
    if (!servicio || !barbero) return { estado, texto: "La selección cambió. ¿Qué servicio te interesa ahora?" };
    if (estado.intencion === "reprogramar") {
      return {
        resumenVerificado: "propuesta",
        estado: { ...estado, paso: "confirmar-reprogramacion", inicio: horario.id, horaSolicitada: horario.texto, opciones: [] },
        texto: `¿Confirmas mover tu cita de ${servicio.nombre} con ${barbero.nombre} al ${estado.fecha} a las ${horario.texto}? Responde «sí» o «no».`,
      };
    }
    return {
      resumenVerificado: "propuesta",
      estado: { ...estado, paso: "confirmar", inicio: horario.id, horaSolicitada: horario.texto, opciones: [],
        cotizacion: { precioCentavos: servicio.precioCentavos, duracionMin: servicio.duracionMin, moneda: barberia.moneda } },
      texto: `${servicio.nombre} con ${barbero.nombre} el ${estado.fecha} a las ${horario.texto} (${servicio.precioTexto}). ¿Confirmas la reserva?`,
    };
  }

  private async elegirReprogramacion(datos: DatosConversacion, barberia: BarberiaPublicaDto, ahora: Date, seleccion: Partial<EstadoConversacion> = {}) {
    if (!datos.ajustes.funciones.reservas || !this.d.reprogramar) return { estado: MENU, texto: "No puedo mover citas por este chat. Contacta con la barbería." };
    const citas = await this.d.listar(datos.barberiaId, datos.telefono, ahora);
    const estado: EstadoConversacion = { paso: "elegir-reprogramacion", intencion: "reprogramar",
      fecha: seleccion.fecha, horaSolicitada: seleccion.horaSolicitada, franja: seleccion.franja };
    if (citas.length === 1) return this.prepararReprogramacion(datos, barberia, estado, citas[0]!.id, ahora);
    return mostrar("elegir-reprogramacion", citas.map((c) => ({ id: c.id, texto: this.etiquetaCita(c, barberia.zonaHoraria) })),
      "¿Cuál de tus citas quieres mover? Puedes decir «la primera». ", estado);
  }

  private async prepararReprogramacion(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, id: string, ahora: Date) {
    const reserva = await this.d.reservas.obtener(datos.barberiaId, id);
    if (!reserva?.servicioId || reserva.telefono !== datos.telefono ||
        reserva.inicio <= ahora || !(reserva.estado === "PENDIENTE" || reserva.estado === "CONFIRMADA") ||
        !barberia.barberos.some((b) => b.id === reserva.barberoId && b.servicioIds.includes(reserva.servicioId!))) {
      return { estado: MENU, texto: "No puedo mover esa cita por chat. Contacta con la barbería." };
    }
    return this.continuar(barberia, { ...estado, opciones: [], reservaId: id, inicioAnterior: reserva.inicio.toISOString() },
      { servicioId: reserva.servicioId, barberoId: reserva.barberoId }, ahora);
  }

  private async confirmarReprogramacion(datos: DatosConversacion, estado: EstadoConversacion): Promise<RespuestaConversacion> {
    if (!datos.ajustes.funciones.reservas || !this.d.reprogramar || !estado.reservaId || !estado.inicio || !estado.inicioAnterior) {
      return { estado: MENU, texto: "No se pudo mover la cita. Vuelve a consultar tus citas." };
    }
    if (datos.vigente && !await datos.vigente()) return { estado, texto: "", silenciar: true };
    try {
      await this.d.reprogramar({ barberiaId: datos.barberiaId, reservaId: estado.reservaId, telefono: datos.telefono,
        inicioAnterior: new Date(estado.inicioAnterior), inicio: new Date(estado.inicio) });
      return { estado: MENU, texto: `Tu cita quedó para el ${estado.fecha} a las ${estado.horaSolicitada}.` };
    } catch (error) {
      if (!(error instanceof ErrorConflicto || error instanceof ErrorNoEncontrado || error instanceof ErrorReglaNegocio)) throw error;
      return { estado: MENU, texto: "No se pudo mover la cita. Revisa tus citas antes de volver a intentarlo." };
    }
  }

  private async crear(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date): Promise<RespuestaConversacion> {
    // Las citas nuevas se cierran en la web; aquí solo llega una que viniera de un estado antiguo.
    if (!this.d.reservaEnChat && estado.intencion !== "reprogramar") return this.haciaLaWeb(datos, barberia, { estado, texto: "" }, ahora);
    const { servicioId, barberoId, inicio, fecha } = estado;
    if (!servicioId || !barberoId || !inicio || !fecha) return { estado, texto: "Falta un dato de la reserva. ¿Qué horario quieres elegir?" };
    if (datos.vigente && !await datos.vigente()) return { estado, texto: "", silenciar: true };
    if (!estado.cotizacion) {
      const propuesta = await this.continuar(barberia, estado, {}, ahora);
      return { ...propuesta, muestraPropuesta: true };
    }
    try {
      const reserva = await this.d.crear.ejecutar({
        barberiaId: datos.barberiaId, servicioId, barberoId, inicio: new Date(inicio),
        cliente: { telefono: datos.telefono, nombre: datos.nombre },
        // El cliente acaba de aceptar la propuesta: no se le pregunta otra vez si viene.
        confirmada: true, cotizacion: estado.cotizacion,
        ...(datos.canal === "simulador" ? { notas: "Reserva de prueba del simulador de WhatsApp" } : {}),
      });
      if (reserva.adelanto && reserva.estado === "PENDIENTE") {
        return {
          estado: { paso: "menu" },
          texto: `¡Te aparté la cita! ${reserva.servicio.nombre} con ${reserva.barbero.nombre}, ${reserva.fecha} a las ${reserva.hora}.\n\n`
            + `Para confirmarla, adelanta *${reserva.adelanto.montoTexto}*. Ahora te envío el QR: paga y mándame aquí la foto del comprobante.`,
        };
      }
      return {
        estado: { paso: "menu" },
        texto: `¡Listo! Tu cita quedó confirmada: ${reserva.servicio.nombre} con ${reserva.barbero.nombre}, ${reserva.fecha} a las ${reserva.hora}. Te esperamos.`,
      };
    } catch (error) {
      if (error instanceof CotizacionReservaCambio) {
        return { estado: { paso: "menu", memoria: { servicioId } },
          texto: "Cambió el precio o la duración del servicio. No hice la reserva. Pide el horario de nuevo para ver la propuesta actual." };
      }
      if (!(error instanceof ErrorConflicto || error instanceof ErrorNoEncontrado || error instanceof ErrorReglaNegocio)) throw error;
      const disponibles = await this.horarios(barberia, { ...estado, paso: "fecha", horaSolicitada: undefined, opciones: [] }, fecha, ahora);
      return { ...disponibles, texto: `No se pudo reservar ese horario.\n${disponibles.texto}` };
    }
  }

  private async cancelables(datos: DatosConversacion, barberia: BarberiaPublicaDto, ahora: Date,
    seleccion?: Pick<EstadoConversacion, "fecha" | "horaSolicitada" | "servicioId" | "barberoId">, varias = false) {
    const citas = await this.d.listar(datos.barberiaId, datos.telefono, ahora);
    const zona = barberia.zonaHoraria;
    const lista = citas.map((c) => ({
      id: c.id, texto: this.etiquetaCita(c, zona), inicio: c.inicio.toISOString(),
    }));
    const servicio = barberia.servicios.find((s) => s.id === seleccion?.servicioId)?.nombre;
    const barbero = barberia.barberos.find((b) => b.id === seleccion?.barberoId)?.nombre;
    const candidatas = lista.filter((_, i) => {
      const cita = citas[i]!;
      return (!seleccion?.fecha || fechaLocal(cita.inicio, zona) === seleccion.fecha) &&
        (!seleccion?.horaSolicitada || etiquetaHora(minutoLocal(cita.inicio, zona)) === seleccion.horaSolicitada) &&
        (!servicio || cita.servicio.nombre === servicio) && (!barbero || cita.barbero.nombre === barbero);
    });
    if (!varias && (seleccion || datos.desdeVoz) && candidatas.length === 1) return this.proponerCancelacion(candidatas[0]!);
    const opciones = seleccion ? candidatas : lista;
    const titulo = varias ? "Por aquí puedes cancelar una cita a la vez. ¿Con cuál empezamos?" : "¿Cuál de estas citas quieres cancelar?";
    return opciones.length ? { ...mostrar("cancelar", opciones, titulo), resumenVerificado: "citas" as const }
      : { estado: MENU, texto: "No encontré una cita que coincida.", tocables: [{ id: "m:citas", titulo: "Mis citas" }] };
  }

  private proponerCancelacion(opcion: OpcionConversacion): RespuestaConversacion {
    return { estado: { paso: "confirmar-cancelacion", reservaId: opcion.id, inicioAnterior: opcion.inicio },
      texto: `¿Quieres cancelar esta cita?\n\n${opcion.texto}\n\nPara hacerlo, toca «Sí, cancelar» o escribe «sí».`,
      resumenVerificado: "citas" };
  }

  private etiquetaCita(cita: CitaConversacion, zona: string) {
    const dia = fechaLocal(cita.inicio, zona);
    const fecha = new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "short", timeZone: zona }).format(cita.inicio);
    return `${NOMBRE_DIA[diaFicha(dia)]} ${fecha} · ${etiquetaHora(minutoLocal(cita.inicio, zona))} — ${cita.servicio.nombre} con ${cita.barbero.nombre}`;
  }

  private async gestionar(datos: DatosConversacion, estado: EstadoConversacion, accion: "confirmar" | "cancelar"): Promise<RespuestaConversacion> {
    const reserva = estado.reservaId ? await this.d.reservas.obtener(datos.barberiaId, estado.reservaId) : null;
    if (!reserva || reserva.telefono !== datos.telefono) return { estado: MENU, texto: "No encontramos la cita." };
    if (accion === "cancelar" && estado.inicioAnterior && reserva.inicio?.toISOString() !== estado.inicioAnterior) {
      return { estado: MENU, texto: "La hora de esa cita cambió. No la cancelé; revisa tus citas y vuelve a seleccionarla.",
        tocables: [{ id: "m:citas", titulo: "Mis citas" }] };
    }
    if (datos.vigente && !await datos.vigente()) return { estado, texto: "", silenciar: true };
    try { await this.d.reservas[accion](datos.barberiaId, reserva.id); } catch (error) {
      if (!(error instanceof ErrorReglaNegocio || error instanceof ErrorNoEncontrado)) throw error;
      return { estado: MENU, texto: "Esa cita ya no se puede modificar." };
    }
    return { estado: MENU, texto: `Cita ${accion === "confirmar" ? "confirmada" : "cancelada"}.` };
  }
}
