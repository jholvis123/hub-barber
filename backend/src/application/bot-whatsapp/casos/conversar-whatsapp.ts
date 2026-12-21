import { ErrorConflicto, ErrorNoEncontrado, ErrorReglaNegocio, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { etiquetaHora, fechaLocal, leerFecha, minutoLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import type { ObtenerBarberiaPublica } from "../../barberias/casos/obtener-barberia-publica.js";
import type { BarberiaPublicaDto } from "../../barberias/dto/barberia-publica.dto.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { ConsultarDisponibilidad } from "../../disponibilidad/casos/consultar-disponibilidad.js";
import type { CrearReserva } from "../../reservas/casos/crear-reserva.js";
import type { ReprogramarReservaCliente } from "../../reservas/casos/reprogramar-reserva-cliente.js";
import type { AjustesWhatsapp } from "../puertos/conexiones-whatsapp.js";
import type { ConversacionesWhatsapp, EstadoConversacion, OpcionConversacion, RespuestaConversacion } from "../puertos/conversaciones-whatsapp.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import { contextoInterpretacion, normalizarChat, redactarCredenciales, reglaChat, solicitudFueraDeAlcance } from "../mensajes/lenguaje-conversacion.js";
import { INTENCIONES_CONVERSACION, type InterpretadorConversacion, type LecturaConversacion, type MotorConversacion } from "../puertos/interpretador-conversacion.js";
import type { ProteccionChatWhatsapp } from "../puertos/proteccion-chat-whatsapp.js";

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
}

export interface CitaConversacion {
  id: string;
  inicio: Date;
  servicio: { nombre: string };
  barbero: { nombre: string };
}

interface Dependencias {
  conversaciones: ConversacionesWhatsapp;
  catalogo: Pick<ObtenerBarberiaPublica, "ejecutar">;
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
const POR_PAGINA = 8;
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

function opciones(estado: EstadoConversacion, titulo: string): RespuestaConversacion {
  const total = estado.opciones ?? [];
  const pagina = estado.pagina ?? 0;
  const inicio = pagina * POR_PAGINA;
  const lista = total.slice(inicio, inicio + POR_PAGINA).map((opcion, i) => `${i + 1}. ${opcion.texto}`);
  const controles = [pagina > 0 && "anterior", inicio + POR_PAGINA < total.length && "más", "menú"].filter(Boolean);
  return { estado, texto: `${titulo}\n${lista.join("\n")}\n\n${controles.join(" · ")}` };
}

function mostrar(paso: EstadoConversacion["paso"], lista: OpcionConversacion[], titulo: string, estado = MENU): RespuestaConversacion {
  return lista.length ? opciones({ ...estado, paso, opciones: lista, pagina: 0 }, titulo)
    : { estado: MENU, texto: "No hay opciones disponibles. Escribe «menú» o «web»." };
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
    const barberia = await this.d.catalogo.ejecutar(datos.slug);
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
      estado = { ...estado, historial };
      const respuesta = await this.decidir(datos, barberia, estado, ahora);
      const memoria = { ...estado.memoria };
      for (const clave of ["servicioId", "barberoId", "fecha", "horaSolicitada"] as const) {
        const valor = respuesta.estado[clave] ?? estado[clave];
        if (valor) memoria[clave] = valor;
      }
      const eventos: NonNullable<EstadoConversacion["historial"]> = [
        ...historial, { rol: "cliente", evento: respuesta.estado.intencion ?? "mensaje" },
        { rol: "asistente", evento: respuesta.estado.paso },
      ];
      return { motor: "reglas", ...respuesta, estado: {
        ...respuesta.estado, memoria, historial: limite === 0 ? [] : eventos.slice(-limite),
        ultimoEntranteEn: datos.recibidoEn?.toISOString(),
      } };
    });
  }

  private async decidir(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date): Promise<RespuestaConversacion> {
    const texto = normalizarChat(datos.texto);
    const hoy = fechaLocal(ahora, barberia.zonaHoraria);
    const comando = reglaChat(datos.texto, estado, hoy);
    if (comando && (["confirmar", "confirmar cita", "menu", "web", "equipo", "mas", "anterior"].includes(comando) || /^[1-8]$/.test(comando))) {
      return this.reglas(datos, barberia, estado, ahora, comando);
    }
    if (((estado.intencion === "reservar" || estado.intencion === "reprogramar") && !datos.ajustes.funciones.reservas) ||
        (estado.intencion === "horarios" && !datos.ajustes.funciones.horarios)) return menu(datos, barberia.nombre);
    const local = () => {
      if (comando) return this.reglas(datos, barberia, estado, ahora, comando);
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
      return this.reglas(datos, barberia, estado, ahora, "");
    };
    if (!this.d.interpretador || datos.motor === "reglas" || (!this.d.interpretador.prioritario && comando)) return local();
    if (!this.d.interpretador.prioritario && ["hora", "servicio", "barbero"].includes(estado.paso)
      && estado.opciones?.some((o) => normalizarChat(o.texto.split(" — ")[0] ?? "") === texto)) return local();
    const contexto = contextoInterpretacion(datos.texto, datos.nombre, datos.telefono, barberia, estado, ahora);
    if (!contexto?.entrada.mensaje.trim()) return local();
    const r = await this.d.interpretador.interpretar(contexto.entrada, { barberiaId: datos.barberiaId, motor: datos.motor, cliente: datos.cliente })
      .catch(() => ({ lectura: null, motor: "reglas", fallback: "error-proveedor" } as const));
    if (r.fallback === "limite") {
      return { estado, texto: "Por ahora atiendo sin IA. Puedes consultar «servicios», «horarios» o «mis citas».", motor: "reglas", fallback: "limite" };
    }
    if (!r.lectura || r.lectura.intencion === "desconocida") return { ...await local(), motor: "reglas", fallback: r.fallback };
    const { lectura } = r;
    if (!INTENCIONES_CONVERSACION.includes(lectura.intencion) || lectura.servicio !== null && !contexto.servicios[lectura.servicio - 1] ||
        lectura.barbero !== null && !contexto.barberos[lectura.barbero - 1]) {
      return { ...await local(), fallback: "sin-interpretacion" };
    }
    const seleccion = {
      servicioId: lectura.servicio ? contexto.servicios[lectura.servicio - 1]?.id : undefined,
      barberoId: lectura.barbero ? contexto.barberos[lectura.barbero - 1]?.id : undefined,
      fecha: lectura.fecha ?? undefined, horaSolicitada: lectura.hora ?? undefined,
      franja: lectura.hora ? lectura.franja ?? "exacta" as const : undefined,
    };
    if (lectura.intencion === "hola" && this.d.interpretador.prioritario) {
      const saludo = r.saludo || (r.nombreAsistente ? `Soy ${r.nombreAsistente}, de ${barberia.nombre}.` : `Te doy la bienvenida a ${barberia.nombre}.`);
      return { estado, motor: r.motor, texto: [cortesia(lectura.introduccion, r.emojis, r.breve), saludo, "¿En qué te puedo ayudar?"].filter(Boolean).join(" ") };
    }
    const respuesta = await this.natural(datos, barberia, estado, ahora, lectura, seleccion);
    const introduccion = cortesia(lectura.introduccion, r.emojis, r.breve);
    return { ...respuesta, texto: introduccion ? `${introduccion} ${respuesta.texto}` : respuesta.texto, motor: r.motor };
  }

  private async natural(
    datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date,
    lectura: LecturaConversacion, seleccion: Pick<EstadoConversacion, "servicioId" | "barberoId" | "fecha" | "horaSolicitada" | "franja">,
  ): Promise<RespuestaConversacion> {
    switch (lectura.intencion) {
      case "servicios": {
        const servicio = datos.ajustes.funciones.servicios && this.servicios(barberia).find((s) => s.id === seleccion.servicioId);
        return servicio ? { estado, texto: servicio.texto } : this.reglas(datos, barberia, estado, ahora, "servicios");
      }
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
        if (!intencion || !datos.ajustes.funciones[intencion === "horarios" ? "horarios" : "reservas"]) {
          return this.reglas(datos, barberia, estado, ahora, "");
        }
        // Una interpretación jamás confirma, aunque el mensaje original use la palabra «confirmar».
        const siguiente = Object.fromEntries(Object.entries(seleccion).filter(([, valor]) => valor !== undefined));
        // Una solicitud nueva no hereda una confirmación pendiente ni un horario elegido de otro turno.
        const base = lectura.intencion === "continuar" || estado.intencion === intencion ? estado : MENU;
        if (intencion === "reprogramar") {
          if (!base.reservaId) return this.reglas(datos, barberia, estado, ahora, "");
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
    const siguiente = { ...estado, ...cambios };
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

  private async reglas(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date, comando: string): Promise<RespuestaConversacion> {
    const f = datos.ajustes.funciones;
    switch (comando) {
      case "menu":
      case "hola": return menu(datos, barberia.nombre);
      case "web": return { estado: MENU, texto: "Continúa la reserva en la web.", abrirWeb: true };
      case "equipo": return { estado: MENU, texto: barberia.direccion
        ? `Puedes hablar con el equipo de ${barberia.nombre} en ${barberia.direccion}. Si prefieres reservar, escribe «web».`
        : `Escribe «web» para abrir la ficha de ${barberia.nombre} y consultar sus datos de contacto.` };
      case "servicios": return f.servicios ? mostrar("lista", this.servicios(barberia), "Servicios y precios:") : menu(datos, barberia.nombre);
      case "barberos": return f.barberos ? mostrar("lista", barberia.barberos.map((b) => ({ id: b.id, texto: b.nombre })), "Barberos activos:") : menu(datos, barberia.nombre);
      case "horarios":
      case "reservar": return (comando === "reservar" ? f.reservas : f.horarios)
        ? mostrar("servicio", this.servicios(barberia), "Envía el número del servicio:", { paso: "menu", intencion: comando })
        : menu(datos, barberia.nombre);
      case "cancelar": return f.cancelaciones ? this.cancelables(datos, barberia, ahora) : menu(datos, barberia.nombre);
      case "reprogramar": return this.elegirReprogramacion(datos, barberia, ahora);
      case "mis_citas": {
        const citas = await this.d.listar(datos.barberiaId, datos.telefono, ahora);
        return { estado, texto: citas.length ? `Tus citas próximas:\n${citas.slice(0, 8).map((cita) => this.etiquetaCita(cita, barberia.zonaHoraria)).join("\n")}`
          : "No encontré citas próximas para este número." };
      }
    }
    if (((estado.intencion === "reservar" || estado.intencion === "reprogramar") && !f.reservas) || (estado.intencion === "horarios" && !f.horarios) ||
        (estado.paso.includes("cancel") && !f.cancelaciones)) return menu(datos, barberia.nombre);
    const pagina = estado.pagina ?? 0;
    if (estado.opciones && comando === "mas" && (pagina + 1) * POR_PAGINA < estado.opciones.length) {
      return opciones({ ...estado, pagina: pagina + 1 }, "Más opciones:");
    }
    if (estado.opciones && comando === "anterior" && pagina > 0) return opciones({ ...estado, pagina: pagina - 1 }, "Opciones:");
    const indice = /^[1-8]$/.test(comando) ? Number(comando) - 1 : -1;
    const seleccion = indice >= 0 ? estado.opciones?.[pagina * POR_PAGINA + indice] : undefined;
    switch (estado.paso) {
      case "servicio": {
        if (!seleccion) return opciones(estado, "Envía el número del servicio:");
        return this.continuar(barberia, estado, { servicioId: seleccion.id }, ahora);
      }
      case "barbero":
        return seleccion ? this.continuar(barberia, estado, { barberoId: seleccion.id }, ahora)
          : opciones(estado, "Envía el número del barbero:");
      case "fecha":
        return this.horarios(barberia, estado, comando, ahora);
      case "hora":
        if (!seleccion) return opciones(estado, "Envía el número del horario:");
        return this.proponerReserva(barberia, estado, seleccion);
      case "confirmar":
        return comando === "confirmar" ? this.crear(datos, barberia, estado, ahora) : { estado, texto: "Escribe «confirmar» para reservar o «menú» para salir." };
      case "confirmar-cita":
        return comando === "confirmar cita" ? this.gestionar(datos, estado, "confirmar") : menu(datos, barberia.nombre);
      case "cancelar":
        if (!seleccion) return opciones(estado, "Envía el número de la cita:");
        return { estado: { paso: "confirmar-cancelacion", reservaId: seleccion.id }, texto: `Elegiste ${seleccion.texto}. Escribe «confirmar» para cancelar o «menú» para conservar la cita.` };
      case "confirmar-cancelacion":
        return comando === "confirmar" ? this.gestionar(datos, estado, "cancelar") : { estado, texto: "Escribe «confirmar» para cancelar o «menú» para conservar la cita." };
      case "elegir-reprogramacion":
        return seleccion ? this.prepararReprogramacion(datos, barberia, estado, seleccion.id, ahora)
          : opciones(estado, "¿Cuál de tus citas quieres mover? Puedes decir «la primera».");
      case "confirmar-reprogramacion":
        return comando === "confirmar" ? this.confirmarReprogramacion(datos, estado)
          : { estado, texto: "Responde «sí» para mover la cita o «no» para conservarla." };
      default:
        return menu(datos, barberia.nombre);
    }
  }

  private servicios(barberia: BarberiaPublicaDto) {
    return barberia.servicios.map((s) => ({ id: s.id, texto: `${s.nombre} — ${s.precioTexto} · ${s.duracionMin} min` }));
  }

  private async horarios(barberia: BarberiaPublicaDto, estado: EstadoConversacion, fecha: string, ahora: Date): Promise<RespuestaConversacion> {
    const { barberoId, servicioId } = estado;
    if (!barberoId || !servicioId) return { estado: MENU, texto: "Reinicia la consulta desde «menú»." };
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
        texto: "No hay horarios libres en esa franja. ¿Te sirve otra hora o fecha?" };
      if (!lista.length) return { estado: { ...estado, paso: "fecha", fecha: undefined, opciones: [] }, texto: "No hay horarios libres ese día. Envía otra fecha." };
      const solicitada = lista.find((o) => o.texto === estado.horaSolicitada);
      if (solicitada && estado.intencion !== "horarios") return this.proponerReserva(barberia, { ...estado, fecha }, solicitada);
      const titulo = estado.horaSolicitada && !rango
        ? `${solicitada ? `Sí, las ${solicitada.texto} están libres.` : `Las ${estado.horaSolicitada} no están disponibles.`}\nHorarios libres el ${fecha}:`
        : `Horarios libres el ${fecha}:`;
      return mostrar(estado.intencion === "horarios" ? "lista" : "hora", lista, titulo, { ...estado, fecha, horaSolicitada: undefined });
    } catch (error) {
      if (!(error instanceof ErrorNoEncontrado)) throw error;
      return { estado: MENU, texto: "El servicio o el barbero ya no está disponible. Escribe «menú»." };
    }
  }

  private proponerReserva(barberia: BarberiaPublicaDto, estado: EstadoConversacion, horario: OpcionConversacion): RespuestaConversacion {
    const servicio = barberia.servicios.find((s) => s.id === estado.servicioId);
    const barbero = barberia.barberos.find((b) => b.id === estado.barberoId);
    if (!servicio || !barbero) return { estado: MENU, texto: "La selección cambió. Vuelve a «reservar»." };
    if (estado.intencion === "reprogramar") {
      return {
        estado: { ...estado, paso: "confirmar-reprogramacion", inicio: horario.id, horaSolicitada: horario.texto, opciones: [] },
        texto: `¿Confirmas mover tu cita de ${servicio.nombre} con ${barbero.nombre} al ${estado.fecha} a las ${horario.texto}? Responde «sí» o «no».`,
      };
    }
    return {
      estado: { ...estado, paso: "confirmar", inicio: horario.id, horaSolicitada: horario.texto, opciones: [] },
      texto: `${servicio.nombre} con ${barbero.nombre} el ${estado.fecha} a las ${horario.texto} (${servicio.precioTexto}). ¿Confirmas la reserva? Responde «sí» o «confirmar».`,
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
    if (!servicioId || !barberoId || !inicio || !fecha) return { estado: MENU, texto: "Reinicia la reserva desde «menú»." };
    try {
      const reserva = await this.d.crear.ejecutar({
        barberiaId: datos.barberiaId, servicioId, barberoId, inicio: new Date(inicio),
        cliente: { telefono: datos.telefono, nombre: datos.nombre },
        ...(datos.canal === "simulador" ? { notas: "Reserva de prueba del simulador de WhatsApp" } : {}),
      });
      return {
        estado: { paso: "confirmar-cita", reservaId: reserva.id },
        texto: `Cita registrada: ${reserva.servicio.nombre} con ${reserva.barbero.nombre}, ${reserva.fecha} a las ${reserva.hora}. Escribe «confirmar cita» para confirmarla.`,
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
    return opciones.length ? mostrar("cancelar", opciones, "Envía el número de la cita que quieres cancelar:")
      : { estado: MENU, texto: "No encontré una cita que coincida. Escribe «cancelar» para consultar tus citas activas." };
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
    return { estado: MENU, texto: `Cita ${accion === "confirmar" ? "confirmada" : "cancelada"}. Escribe «menú» para seguir.` };
  }
}
