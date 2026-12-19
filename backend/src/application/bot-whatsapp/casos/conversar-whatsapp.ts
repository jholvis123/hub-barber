import { ErrorConflicto, ErrorNoEncontrado, ErrorReglaNegocio, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { etiquetaHora, fechaLocal, leerFecha, minutoLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import type { ObtenerBarberiaPublica } from "../../barberias/casos/obtener-barberia-publica.js";
import type { BarberiaPublicaDto } from "../../barberias/dto/barberia-publica.dto.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { ConsultarDisponibilidad } from "../../disponibilidad/casos/consultar-disponibilidad.js";
import type { CrearReserva } from "../../reservas/casos/crear-reserva.js";
import type { AjustesWhatsapp } from "../puertos/conexiones-whatsapp.js";
import type { ConversacionesWhatsapp, EstadoConversacion, OpcionConversacion, RespuestaConversacion } from "../puertos/conversaciones-whatsapp.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";

interface DatosConversacion {
  barberiaId: string;
  slug: string;
  canal: string;
  interlocutor: string;
  telefono: string;
  nombre: string | null;
  texto: string;
  ajustes: AjustesWhatsapp;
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
}

const MENU: EstadoConversacion = { paso: "menu" };
const POR_PAGINA = 8;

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
  return { estado: MENU, texto: `${datos.ajustes.bienvenida || `Hola, te damos la bienvenida a ${nombre}.`}\n\nEscribe: ${comandos.join(" · ")}.` };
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
    return this.d.conversaciones.procesar(clave, ahora, (estado) => this.decidir(datos, barberia, estado, ahora));
  }

  private async decidir(datos: DatosConversacion, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date): Promise<RespuestaConversacion> {
    const comando = datos.texto.trim().toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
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
    }
    if ((estado.intencion === "reservar" && !f.reservas) || (estado.intencion === "horarios" && !f.horarios) ||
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
        const lista = barberia.barberos.filter((b) => b.servicioIds.includes(seleccion.id)).map((b) => ({ id: b.id, texto: b.nombre }));
        return mostrar("barbero", lista, "Envía el número del barbero:", { ...estado, servicioId: seleccion.id });
      }
      case "barbero":
        return seleccion ? { estado: { ...estado, paso: "fecha", barberoId: seleccion.id, opciones: [] }, texto: "¿Para qué día? Usa AAAA-MM-DD." }
          : opciones(estado, "Envía el número del barbero:");
      case "fecha":
        return this.horarios(barberia, estado, comando, ahora);
      case "hora":
        if (!seleccion) return opciones(estado, "Envía el número del horario:");
        return { estado: { ...estado, paso: "confirmar", inicio: seleccion.id, opciones: [] }, texto: `Elegiste ${estado.fecha} a las ${seleccion.texto}. Escribe «confirmar» para registrar la reserva o «menú» para salir.` };
      case "confirmar":
        return comando === "confirmar" ? this.crear(datos, barberia, estado, ahora) : { estado, texto: "Escribe «confirmar» para reservar o «menú» para salir." };
      case "confirmar-cita":
        return comando === "confirmar cita" ? this.gestionar(datos, estado, "confirmar") : menu(datos, barberia.nombre);
      case "cancelar":
        if (!seleccion) return opciones(estado, "Envía el número de la cita:");
        return { estado: { paso: "confirmar-cancelacion", reservaId: seleccion.id }, texto: `Elegiste ${seleccion.texto}. Escribe «confirmar» para cancelar o «menú» para conservar la cita.` };
      case "confirmar-cancelacion":
        return comando === "confirmar" ? this.gestionar(datos, estado, "cancelar") : { estado, texto: "Escribe «confirmar» para cancelar o «menú» para conservar la cita." };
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
      return { estado, texto: "Envía una fecha válida en formato AAAA-MM-DD." };
    }
    const hoy = fechaLocal(ahora, barberia.zonaHoraria);
    if (fecha < hoy || fecha > sumarDias(hoy, 90)) return { estado, texto: "Elige una fecha entre hoy y los siguientes 90 días." };
    try {
      const r = await this.d.disponibilidad.ejecutar({ barberiaId: barberia.id, barberoId, servicioId, fecha });
      const lista = r.horarios.filter((h) => h.disponible).map((h) => ({ id: h.inicio, texto: h.hora }));
      if (!lista.length) return { estado: { ...estado, paso: "fecha", opciones: [] }, texto: "No hay horarios libres ese día. Envía otra fecha." };
      return mostrar(estado.intencion === "reservar" ? "hora" : "lista", lista, `Horarios libres el ${fecha}:`, { ...estado, fecha });
    } catch (error) {
      if (!(error instanceof ErrorNoEncontrado)) throw error;
      return { estado: MENU, texto: "El servicio o el barbero ya no está disponible. Escribe «menú»." };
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
      const disponibles = await this.horarios(barberia, { ...estado, paso: "fecha", opciones: [] }, fecha, ahora);
      return { ...disponibles, texto: `No se pudo reservar ese horario.\n${disponibles.texto}` };
    }
  }

  private async cancelables(datos: DatosConversacion, barberia: BarberiaPublicaDto, ahora: Date) {
    const citas = await this.d.listar(datos.barberiaId, datos.telefono, ahora);
    const zona = barberia.zonaHoraria;
    const lista = citas.map((c) => ({
      id: c.id, texto: `${fechaLocal(c.inicio, zona)} ${etiquetaHora(minutoLocal(c.inicio, zona))} — ${c.servicio.nombre} con ${c.barbero.nombre}`,
    }));
    return mostrar("cancelar", lista, "Envía el número de la cita que quieres cancelar:");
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
