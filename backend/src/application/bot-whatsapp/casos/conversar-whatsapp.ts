import { ErrorConflicto, ErrorNoEncontrado, ErrorReglaNegocio, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { etiquetaHora, fechaLocal, leerFecha, minutoLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import type { BarberiaPublicaDto } from "../../barberias/dto/barberia-publica.dto.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { ConsultarDisponibilidad } from "../../disponibilidad/casos/consultar-disponibilidad.js";
import type { CrearReserva } from "../../reservas/casos/crear-reserva.js";
import type { ReprogramarReservaCliente } from "../../reservas/casos/reprogramar-reserva-cliente.js";
import type { AjustesWhatsapp } from "../puertos/conexiones-whatsapp.js";
import type { ConversacionesWhatsapp, EstadoConversacion, OpcionConversacion, RespuestaConversacion } from "../puertos/conversaciones-whatsapp.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import { contextoInterpretacion, fechaDeChat, normalizarChat, OPCIONES_CHAT_POR_PAGINA, redactarCredenciales, reglaChat, solicitudFueraDeAlcance } from "../mensajes/lenguaje-conversacion.js";
import { INTENCIONES_CONVERSACION, type IntencionCatalogo, type InterpretadorConversacion, type LecturaConversacion, type MotorConversacion } from "../puertos/interpretador-conversacion.js";
import type { ProteccionChatWhatsapp } from "../puertos/proteccion-chat-whatsapp.js";
import { fundamentarCatalogo } from "../mensajes/fundamentar-catalogo.js";
import { redactarHechoCatalogo, redactarResumenVerificado } from "../mensajes/redaccion-conversacional.js";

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
  cliente?: Parameters<InterpretadorConversacion["interpretar"]>[1]["cliente"];
  recibidoEn?: Date;
  revisionCatalogo?: bigint;
}

export interface CitaConversacion {
  id: string;
  inicio: Date;
  servicio: { nombre: string };
  barbero: { nombre: string };
}

interface Dependencias {
  conversaciones: ConversacionesWhatsapp;
  catalogo: { ejecutar(slug: string, barberiaId: string, revision?: bigint): Promise<BarberiaPublicaDto> };
  disponibilidad: Pick<ConsultarDisponibilidad, "ejecutar">;
  crear: Pick<CrearReserva, "ejecutar">;
  reservas: ReservasCliente;
  listar: (barberiaId: string, telefono: string, ahora: Date) => Promise<CitaConversacion[]>;
  reloj: Reloj;
  interpretador?: InterpretadorConversacion;
  proteccion?: Pick<ProteccionChatWhatsapp, "registrar">;
  reprogramar?: ReprogramarReservaCliente["ejecutar"];
}

const MENU: EstadoConversacion = { paso: "menu" };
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
  if (numeradas) return { estado, texto: `${titulo}\n${lista.map((texto, i) => `${i + 1}. ${texto}`).join("\n")}` };
  return { estado, texto: `${titulo} ${listaNatural.format(lista)}.${inicio + POR_PAGINA < total.length ? " Si quieres, te muestro más opciones." : ""}` };
}

function mostrar(paso: EstadoConversacion["paso"], lista: OpcionConversacion[], titulo: string, estado = MENU): RespuestaConversacion {
  if (!lista.length) return { estado, texto: "Por ahora no tengo opciones disponibles para eso." };
  return opciones({ ...estado, paso, opciones: lista, pagina: 0 }, titulo);
}

function menu(datos: DatosConversacion, nombre: string): RespuestaConversacion {
  const f = datos.ajustes.funciones;
  const comandos = [f.servicios && "servicios", f.barberos && "barberos", f.horarios && "horarios",
    f.reservas && "reservar", f.cancelaciones && "cancelar", "web", "equipo"].filter(Boolean);
  const indicacion = datos.motor === "reglas" ? "Escribe:" : "Cuéntame qué necesitas o elige una opción:";
  return { estado: MENU, texto: `${datos.ajustes.bienvenida || `Hola, te damos la bienvenida a ${nombre}.`}\n\n${indicacion} ${comandos.join(" · ")}.` };
}

export class ConversarWhatsapp {
  constructor(private readonly d: Dependencias) {}

  async ejecutar(datos: DatosConversacion): Promise<RespuestaConversacion> {
    if (!datos.ajustes.chatbot) {
      return { estado: MENU, texto: "La reserva por chat está desactivada. Puedes continuar en la web.", abrirWeb: datos.texto.trim().toLowerCase() === "web" };
    }
    const ahora = this.d.reloj.ahora();
    const barberia = await this.d.catalogo.ejecutar(datos.slug, datos.barberiaId, datos.revisionCatalogo);
    if (barberia.id !== datos.barberiaId) throw new ErrorNoEncontrado("Barbería no encontrada");
    const clave = { barberiaId: datos.barberiaId, canal: datos.canal, interlocutor: datos.interlocutor };
    return this.d.conversaciones.procesar(clave, ahora, async (estado) => {
      if (datos.recibidoEn && estado.ultimoEntranteEn && +datos.recibidoEn < Date.parse(estado.ultimoEntranteEn)) {
        return { estado, motor: "reglas", texto: "Ese mensaje llegó fuera de orden. Responde al último mensaje para continuar." };
      }
      if (solicitudFueraDeAlcance(datos.texto) || redactarCredenciales(datos.texto) !== datos.texto) {
        await this.d.proteccion?.registrar(datos.barberiaId, "politica", ahora);
        return { estado, motor: "reglas", texto: "Puedo ayudarte con servicios, horarios y tus citas en esta barbería." };
      }
      const limite = Math.min(10, datos.memoriaMensajes ?? 10);
      // El historial no guarda texto, nombres ni respuestas del proveedor.
      const historial = limite === 0 ? [] : (estado.historial ?? []).filter((h) =>
        (h?.rol === "cliente" || h?.rol === "asistente") && EVENTOS_MEMORIA.has(h.evento)).slice(-limite);
      estado = { ...estado, historial, intercambioCatalogo: limite ? estado.intercambioCatalogo : undefined };
      const respuesta = await this.decidir(datos, barberia, estado, ahora);
      const memoria = { ...estado.memoria, ...respuesta.estado.memoria };
      for (const clave of ["servicioId", "barberoId", "fecha", "horaSolicitada"] as const) {
        const valor = respuesta.estado[clave] ?? estado[clave];
        if (valor && respuesta.estado.memoria?.[clave] === estado.memoria?.[clave]) memoria[clave] = valor;
      }
      const eventos: NonNullable<EstadoConversacion["historial"]> = [
        ...historial, { rol: "cliente", evento: respuesta.evento ?? respuesta.estado.intencion ?? "mensaje" },
        { rol: "asistente", evento: respuesta.estado.paso },
      ];
      return { motor: "reglas", ...respuesta, estado: {
        ...respuesta.estado, memoria, historial: limite === 0 ? [] : eventos.slice(-limite),
        intercambioCatalogo: limite ? respuesta.estado.intercambioCatalogo ?? estado.intercambioCatalogo : undefined,
        ultimoEntranteEn: datos.recibidoEn?.toISOString(),
      } };
    });
  }

  private async decidir(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date): Promise<RespuestaConversacion> {
    const texto = normalizarChat(datos.texto);
    const hoy = fechaLocal(ahora, barberia.zonaHoraria);
    const comando = reglaChat(datos.texto, estado, hoy);
    if (comando && (["confirmar", "confirmar cita", "rechazar", "menu", "web", "equipo", "mas", "anterior", "numerar"].includes(comando) || /^[1-8]$/.test(comando))) {
      await this.d.proteccion?.registrar(datos.barberiaId, "reglas:comando-local", ahora).catch(() => {});
      return this.reglas(datos, barberia, estado, ahora, comando);
    }
    const local = () => {
      if (comando) return this.reglas(datos, barberia, estado, ahora, comando);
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
      return this.aclarar(estado);
    };
    if (!this.d.interpretador || datos.motor === "reglas" || (!this.d.interpretador.prioritario && comando)) return local();
    if (!this.d.interpretador.prioritario && ["hora", "servicio", "barbero"].includes(estado.paso)
      && estado.opciones?.some((o) => normalizarChat(o.texto.split(" — ")[0] ?? "") === texto)) return local();
    const contexto = contextoInterpretacion(datos.texto, datos.nombre, datos.telefono, barberia, estado, ahora, datos.ajustes.funciones.servicios);
    if (!contexto?.entrada.mensaje.trim()) {
      await this.d.proteccion?.registrar(datos.barberiaId, "reglas:sin-texto", ahora).catch(() => {});
      return local();
    }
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
    const seleccion = {
      servicioId: lectura.servicio ? contexto.servicios[lectura.servicio - 1]?.id : undefined,
      barberoId: lectura.barbero ? contexto.barberos[lectura.barbero - 1]?.id : undefined,
      fecha: lectura.fecha ?? undefined, horaSolicitada: lectura.hora ?? undefined,
      franja: lectura.hora ? lectura.franja ?? "exacta" as const : undefined,
    };
    if (lectura.intencion === "hola" && this.d.interpretador.prioritario) {
      const saludo = r.saludo || (r.nombreAsistente ? `Soy ${r.nombreAsistente}, el asistente virtual de ${barberia.nombre}.` : `Te doy la bienvenida a ${barberia.nombre}.`);
      return { estado, motor: r.motor, texto: [cortesia(lectura.introduccion, r.emojis, r.breve), saludo, this.aclarar(estado, true).texto].filter(Boolean).join(" ") };
    }
    const respuesta = await this.natural(datos, barberia, estado, ahora, lectura, seleccion,
      lectura.compararCon ? contexto.servicios[lectura.compararCon - 1]?.id : undefined, contexto.servicios.length === barberia.servicios.length);
    if (respuesta.resumenVerificado && lectura.respuesta) {
      const texto = redactarResumenVerificado(respuesta.resumenVerificado, lectura.respuesta, respuesta.texto);
      if (texto) return { ...respuesta, texto, motor: r.motor, evento: lectura.intencion, redaccionIa: true };
    }
    if (lectura.respuesta && !respuesta.redaccionIa &&
      (respuesta.resumenVerificado || respuesta.estado.intercambioCatalogo !== estado.intercambioCatalogo)) {
      await this.d.proteccion?.registrar(datos.barberiaId, "reglas:redaccion-no-fundamentada", ahora).catch(() => {});
    }
    const introduccion = respuesta.redaccionIa ? "" : cortesia(lectura.introduccion, r.emojis, r.breve);
    return { ...respuesta, texto: introduccion ? `${introduccion} ${respuesta.texto}` : respuesta.texto, motor: r.motor, evento: lectura.intencion };
  }

  private async natural(
    datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date,
    lectura: LecturaConversacion, seleccion: Pick<EstadoConversacion, "servicioId" | "barberoId" | "fecha" | "horaSolicitada" | "franja">,
    compararCon?: string, catalogoCompleto = true,
  ): Promise<RespuestaConversacion> {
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
      case "horarios":
      case "continuar": {
        const intencion = lectura.intencion === "continuar" ? estado.intencion : lectura.intencion;
        if (!intencion) return this.aclarar(estado);
        if (!datos.ajustes.funciones[intencion === "horarios" ? "horarios" : "reservas"]) return { estado, texto: "Esa opción no está habilitada por chat." };
        // Una interpretación jamás confirma, aunque el mensaje original use la palabra «confirmar».
        const siguiente = Object.fromEntries(Object.entries(seleccion).filter(([, valor]) => valor !== undefined));
        const recordado = estado.memoria?.servicioId;
        if (recordado && !seleccion.servicioId && estado.paso === "servicio" && /^(?:ese|el) mismo$/.test(normalizarChat(datos.texto))) {
          siguiente.servicioId = recordado;
        }
        // Una solicitud nueva no hereda una confirmación pendiente ni un horario elegido de otro turno.
        const base = lectura.intencion === "continuar" || estado.intencion === intencion ? estado
          : estado.intencion === "horarios" && intencion === "reservar"
            ? { ...estado, inicio: undefined } : { ...MENU, servicioId: estado.memoria?.servicioId };
        if (intencion === "reprogramar") {
          if (!base.reservaId) return this.aclarar(estado);
          return this.continuar(barberia, base, { fecha: seleccion.fecha ?? base.fecha, horaSolicitada: seleccion.horaSolicitada, franja: seleccion.franja }, ahora);
        }
        return this.continuar(barberia, { ...base, intencion }, siguiente, ahora);
      }
      case "hola": case "barberos": case "mis_citas": case "web": case "equipo":
        return this.reglas(datos, barberia, estado, ahora, lectura.intencion);
      default:
        return { estado, texto: "Puedo ayudarte con servicios, horarios y tus citas." };
    }
  }

  private async continuar(barberia: BarberiaPublicaDto, estado: EstadoConversacion, cambios: Partial<EstadoConversacion>, ahora: Date): Promise<RespuestaConversacion> {
    const siguiente = { ...estado, ...cambios, inicio: undefined };
    if (!siguiente.servicioId || !barberia.servicios.some((s) => s.id === siguiente.servicioId)) {
      return mostrar("servicio", this.servicios(barberia), "¿Qué servicio quieres?", siguiente);
    }
    const barberos = barberia.barberos.filter((b) => b.servicioIds.includes(siguiente.servicioId!));
    if (!barberos.some((b) => b.id === siguiente.barberoId)) {
      return mostrar("barbero", barberos.map((b) => ({ id: b.id, texto: b.nombre })), "¿Con qué barbero?", { ...siguiente, barberoId: undefined });
    }
    if (!siguiente.fecha) return { estado: { ...siguiente, paso: "fecha", opciones: [] }, texto: "¿Para qué día? Puedes decir «mañana» o indicar la fecha." };
    return this.horarios(barberia, siguiente, siguiente.fecha, ahora);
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
    return { estado, texto: preguntas[estado.paso] ?? (saludo ? "¿En qué te puedo ayudar?" : "¿Buscas un corte, un horario o ayuda con una cita?") };
  }

  private responderServicios(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion,
    intencion: IntencionCatalogo, entidades: Parameters<typeof fundamentarCatalogo>[3] = {}, propuesta?: string | null): RespuestaConversacion {
    if (!datos.ajustes.funciones.servicios) return { estado, texto: "El catálogo no está habilitado por chat." };
    const seguirReserva = intencion === "recomendar_reserva" && datos.ajustes.funciones.reservas &&
      (!estado.intencion || estado.intencion === "reservar") && !estado.reservaId;
    let siguiente: EstadoConversacion = seguirReserva
      ? { ...estado, paso: "servicio", intencion: "reservar", inicio: undefined, opciones: [] } : estado;
    const hecho = fundamentarCatalogo(barberia.servicios, estado, intencion, entidades, datos.texto);
    if (hecho.respuesta === "catalogo" && !estado.intencion && !estado.reservaId) {
      siguiente = { ...estado, paso: "lista", listaDe: "servicios", opciones: this.servicios(barberia), pagina: 0 };
    }
    const texto = redactarHechoCatalogo(hecho.respuesta, propuesta, hecho.dato)
      ?? (hecho.respuesta === "catalogo" && barberia.servicios.length === 1 ? redactarHechoCatalogo("unico", propuesta, hecho.dato) : null);
    return {
      estado: { ...siguiente, intercambioCatalogo: hecho.intercambio,
        ...(hecho.foco && { memoria: { ...siguiente.memoria, servicioId: hecho.foco.id } }) },
      texto: texto ?? hecho.base, ...(texto && { redaccionIa: true }),
    };
  }

  private async reglas(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date, comando: string): Promise<RespuestaConversacion> {
    const f = datos.ajustes.funciones;
    switch (comando) {
      case "menu": return menu(datos, barberia.nombre);
      case "rechazar": return { estado: MENU, texto: "De acuerdo, no haré ese cambio. ¿En qué más te puedo ayudar?" };
      case "hola": return { estado, texto: `¡Buenas! ${this.aclarar(estado, true).texto}` };
      case "web": return { estado: MENU, texto: "Continúa la reserva en la web.", abrirWeb: true };
      case "equipo": return { estado, texto: barberia.direccion
        ? `Puedes hablar con el equipo de ${barberia.nombre} en ${barberia.direccion}.`
        : `Puedes consultar cómo contactar al equipo en la ficha de ${barberia.nombre}.` };
      case "servicios": case "precio": case "recomendar": case "recomendar_reserva": return this.responderServicios(datos, barberia, estado, comando);
      case "barberos": {
        if (!f.barberos) return { estado, texto: "La lista del equipo no está habilitada por chat." };
        const respuesta = mostrar("lista", barberia.barberos.map((b) => ({ id: b.id, texto: b.nombre })), "Puedes atenderte con", { ...estado, listaDe: "barberos" });
        return estado.intencion || estado.reservaId ? { ...respuesta, estado } : respuesta;
      }
      case "otro_barbero": {
        if (!estado.intencion || !estado.servicioId || estado.intencion === "reprogramar") return this.aclarar(estado);
        const barberos = barberia.barberos.filter((b) => b.id !== estado.barberoId && b.servicioIds.includes(estado.servicioId!));
        return barberos.length ? mostrar("barbero", barberos.map((b) => ({ id: b.id, texto: b.nombre })), "También puedes elegir a",
          { ...estado, inicio: undefined, barberoId: undefined, intencion: estado.intencion }) : { estado, texto: "No hay otro barbero para ese servicio." };
      }
      case "horarios":
      case "reservar": return (comando === "reservar" ? f.reservas : f.horarios)
        ? this.continuar(barberia, estado.intencion === comando ? estado : { ...MENU, intencion: comando, servicioId: estado.memoria?.servicioId }, {}, ahora)
        : { estado, texto: "Esa opción no está habilitada por chat." };
      case "cancelar": return f.cancelaciones ? this.cancelables(datos, barberia, ahora) : { estado, texto: "La cancelación no está habilitada por chat." };
      case "reprogramar": return this.elegirReprogramacion(datos, barberia, ahora);
      case "mis_citas": {
        const citas = await this.d.listar(datos.barberiaId, datos.telefono, ahora);
        return { estado, resumenVerificado: "citas", texto: citas.length ? `Tus citas próximas:\n${citas.slice(0, 8).map((cita) => this.etiquetaCita(cita, barberia.zonaHoraria)).join("\n")}`
          : "No encontré citas próximas para este número." };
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
        return { estado: { paso: "confirmar-cancelacion", reservaId: seleccion.id }, texto: `¿Confirmas cancelar tu cita de ${seleccion.texto}?` };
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
      if (!lista.length && rango) return { estado: { ...estado, paso: "fecha", horaSolicitada: undefined, franja: undefined, opciones: [] },
         resumenVerificado: "horarios", texto: "No hay horarios libres en esa franja. ¿Te sirve otra hora o fecha?" };
      if (!lista.length) return { estado: { ...estado, paso: "fecha", fecha: undefined, opciones: [] },
        resumenVerificado: "horarios", texto: "No hay horarios libres ese día. ¿Qué otro día te queda bien?" };
      const solicitada = lista.find((o) => o.texto === estado.horaSolicitada);
      if (solicitada && estado.intencion !== "horarios") return this.proponerReserva(barberia, { ...estado, fecha }, solicitada);
      const titulo = estado.horaSolicitada && !rango
        ? `${solicitada ? `Sí, las ${solicitada.texto} están libres.` : `Las ${estado.horaSolicitada} no están disponibles.`}\nHorarios libres el ${fecha}:`
        : `Horarios libres el ${fecha}:`;
      return { ...mostrar(estado.intencion === "horarios" ? "lista" : "hora", lista, titulo,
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
      estado: { ...estado, paso: "confirmar", inicio: horario.id, horaSolicitada: horario.texto, opciones: [] },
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
    const { servicioId, barberoId, inicio, fecha } = estado;
    if (!servicioId || !barberoId || !inicio || !fecha) return { estado, texto: "Falta un dato de la reserva. ¿Qué horario quieres elegir?" };
    try {
      const reserva = await this.d.crear.ejecutar({
        barberiaId: datos.barberiaId, servicioId, barberoId, inicio: new Date(inicio),
        cliente: { telefono: datos.telefono, nombre: datos.nombre },
        ...(datos.canal === "simulador" ? { notas: "Reserva de prueba del simulador de WhatsApp" } : {}),
      });
      return {
        estado: { paso: "confirmar-cita", reservaId: reserva.id },
        texto: `Cita registrada: ${reserva.servicio.nombre} con ${reserva.barbero.nombre}, ${reserva.fecha} a las ${reserva.hora}. ¿Quieres dejarla confirmada?`,
      };
    } catch (error) {
      if (!(error instanceof ErrorConflicto || error instanceof ErrorNoEncontrado || error instanceof ErrorReglaNegocio)) throw error;
      const disponibles = await this.horarios(barberia, { ...estado, paso: "fecha", horaSolicitada: undefined, opciones: [] }, fecha, ahora);
      return { ...disponibles, texto: `No se pudo reservar ese horario.\n${disponibles.texto}` };
    }
  }

  private async cancelables(datos: DatosConversacion, barberia: BarberiaPublicaDto, ahora: Date,
    seleccion?: Pick<EstadoConversacion, "fecha" | "horaSolicitada" | "servicioId" | "barberoId">) {
    const citas = await this.d.listar(datos.barberiaId, datos.telefono, ahora);
    const zona = barberia.zonaHoraria;
    const lista = citas.map((c) => ({
      id: c.id, texto: this.etiquetaCita(c, zona),
    }));
    const servicio = barberia.servicios.find((s) => s.id === seleccion?.servicioId)?.nombre;
    const barbero = barberia.barberos.find((b) => b.id === seleccion?.barberoId)?.nombre;
    const candidatas = lista.filter((_, i) => {
      const cita = citas[i]!;
      return (!seleccion?.fecha || fechaLocal(cita.inicio, zona) === seleccion.fecha) &&
        (!seleccion?.horaSolicitada || etiquetaHora(minutoLocal(cita.inicio, zona)) === seleccion.horaSolicitada) &&
        (!servicio || cita.servicio.nombre === servicio) && (!barbero || cita.barbero.nombre === barbero);
    });
    if (seleccion && candidatas.length === 1) return {
      estado: { paso: "confirmar-cancelacion" as const, reservaId: candidatas[0]!.id },
      texto: `Encontré tu cita: ${candidatas[0]!.texto}. ¿Confirmas la cancelación? Responde «sí» o «confirmar».`,
    };
    const opciones = seleccion ? candidatas : lista;
    return opciones.length ? mostrar("cancelar", opciones, "Encontré estas citas:")
      : { estado: MENU, texto: "No encontré una cita que coincida. ¿Quieres consultar tus citas activas?" };
  }

  private etiquetaCita(cita: CitaConversacion, zona: string) {
    return `${fechaLocal(cita.inicio, zona)} ${etiquetaHora(minutoLocal(cita.inicio, zona))} — ${cita.servicio.nombre} con ${cita.barbero.nombre}`;
  }

  private async gestionar(datos: DatosConversacion, estado: EstadoConversacion, accion: "confirmar" | "cancelar"): Promise<RespuestaConversacion> {
    const reserva = estado.reservaId ? await this.d.reservas.obtener(datos.barberiaId, estado.reservaId) : null;
    if (!reserva || reserva.telefono !== datos.telefono) return { estado: MENU, texto: "No encontramos la cita." };
    try { await this.d.reservas[accion](datos.barberiaId, reserva.id); } catch (error) {
      if (!(error instanceof ErrorReglaNegocio || error instanceof ErrorNoEncontrado)) throw error;
      return { estado: MENU, texto: "Esa cita ya no se puede modificar." };
    }
    return { estado: MENU, texto: `Cita ${accion === "confirmar" ? "confirmada" : "cancelada"}.` };
  }
}
