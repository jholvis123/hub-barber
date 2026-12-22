import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import { dentroDeVentana } from "../mensajes/ventana-conversacion.js";
import { plantillasDe, type ConfigMensajeria } from "../puertos/config-mensajeria.js";
import { numeroParaVentana, type BarberiaMensajeria, type DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { ReservaParaAviso } from "../puertos/reservas-cliente.js";
import { armarAviso } from "./armar-aviso.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";

export interface DependenciasAvisosGuion {
  directorio: DirectorioBarberias;
  registro: RegistroMensajes;
  enviador: EnviadorMensajes;
  reloj: Reloj;
  config: ConfigMensajeria;
}

export interface ClienteAviso {
  nombre: string | null;
  telefono: string;
}

/** Plantilla «equipo»: {{1}} título, {{2}} cliente, {{3}} detalle, {{4}} turno o qué hacer. */
type ParametrosEquipo = [string, string, string, string];

const cliente = (c: ClienteAviso) => c.nombre ? `${c.nombre} (${c.telefono})` : c.telefono;

/**
 * Avisos al equipo que dispara el guion: una queja o insultos al dueño (con prioridad), un «llego tarde» al barbero.
 * Dentro de las 24 h de WhatsApp va como texto; fuera, con la plantilla aprobada del equipo.
 */
export class AvisosGuion {
  constructor(private readonly d: DependenciasAvisosGuion) {}

  async queja(barberia: BarberiaMensajeria, c: ClienteAviso, texto: string): Promise<boolean> {
    const dueno = await this.d.directorio.telefonoDueno(barberia.id);
    if (!dueno || dueno === c.telefono) return false;
    const resumen = texto.trim().slice(0, 300);
    return this.enviar(barberia, dueno,
      `*Queja de un cliente* (prioridad)\n${cliente(c)} escribió:\n«${resumen}»\n\nEl bot dejó de responder en esa conversación: respóndele desde la bandeja del panel o por aquí.`,
      ["Queja de un cliente (prioridad)", cliente(c), resumen.slice(0, 120) || "Sin detalle", "Respóndele desde la bandeja del panel"]);
  }

  async insultos(barberia: BarberiaMensajeria, c: ClienteAviso): Promise<boolean> {
    const dueno = await this.d.directorio.telefonoDueno(barberia.id);
    if (!dueno || dueno === c.telefono) return false;
    return this.enviar(barberia, dueno,
      `Un cliente (${cliente(c)}) insultó al bot más de una vez y el bot dejó de responderle. Revisa la conversación en la bandeja del panel.`,
      ["Mensajes ofensivos al bot", cliente(c), "El bot dejó de responderle", "Revisa la bandeja del panel"]);
  }

  /** Avisa al barbero de la cita que el cliente llega tarde. */
  async tarde(barberia: BarberiaMensajeria, reserva: ReservaParaAviso, limite: string | null): Promise<boolean> {
    const contacto = (await this.d.directorio.contactosEquipo(barberia.id, reserva.barberoId)).find((x) => x.rol === "barbero");
    if (!contacto || contacto.telefono === reserva.telefono) return false;
    const a = armarAviso(barberia, reserva);
    const quien = a.nombreCliente ?? "Tu cliente";
    return this.enviar(barberia, contacto.telefono,
      `${quien} avisa que llega un poco tarde a su cita de las *${a.horaTexto}* (${a.servicio}).${limite ? ` Le dijimos que lo esperamos hasta las ${limite}.` : ""}`,
      ["Cliente llega tarde", cliente({ nombre: reserva.nombreCliente, telefono: reserva.telefono }), a.servicio, `${a.fechaTexto}, ${a.horaTexto}`]);
  }

  /** Mensaje libre al equipo (resumen del día, ¿llegó?): solo dentro de la ventana o con plantilla. */
  async aEquipo(barberia: BarberiaMensajeria, telefono: string, mensaje: MensajeSaliente, parametros: ParametrosEquipo): Promise<boolean> {
    return this.enviar(barberia, telefono, mensaje, parametros);
  }

  private async enviar(barberia: BarberiaMensajeria, telefono: string, mensaje: string | MensajeSaliente, parametros: ParametrosEquipo): Promise<boolean> {
    const ultimo = await this.d.registro.ultimoEntrante(barberia.id, telefono, numeroParaVentana(barberia));
    if (dentroDeVentana(ultimo, this.d.reloj.ahora())) {
      return this.d.enviador.enviar(barberia, telefono, typeof mensaje === "string" ? { tipo: "texto", texto: mensaje } : mensaje);
    }
    const plantillas = plantillasDe(barberia, this.d.config);
    if (!plantillas.equipo) return false;
    return this.d.enviador.enviar(barberia, telefono, { tipo: "plantilla", nombre: plantillas.equipo, idioma: plantillas.idioma,
      parametros: parametros.map((p) => p.replace(/\s+/g, " ").slice(0, 200)) });
  }
}
