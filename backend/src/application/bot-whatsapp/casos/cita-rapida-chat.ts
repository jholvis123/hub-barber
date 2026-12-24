import { Dinero } from "../../../domain/compartido/dinero.js";
import { ErrorConflicto, ErrorDominio } from "../../../domain/compartido/error-dominio.js";
import {
  faltaEnCitaRapida, idBotonCancelarCitaRapida, idBotonCitaRapida, idBotonConfirmarCitaRapida, juntarPedido, leerBotonCancelarCitaRapida,
  leerBotonCitaRapida, leerBotonConfirmarCitaRapida, leerCitaRapida, pideCitaRapida, type PedidoCitaRapida,
} from "../../../domain/guion-bot/cita-rapida-chat.js";
import { normalizarFrase } from "../../../domain/guion-bot/guion.js";
import type { CitaRapidaDto, DatosCitaRapida } from "../../caja/casos/registrar-cita-rapida.js";
import type { OpcionesCitaRapida } from "../../caja/puertos/repositorio-cita-rapida.js";
import type { GeneradorId } from "../../compartido/puertos/generador-id.js";
import type { MensajeEntrante } from "../mensajes/mensaje-entrante.js";
import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import type { ClaveAtencion } from "../puertos/atencion-whatsapp.js";
import type { BarberiaMensajeria, DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";

export interface DependenciasCitaRapidaChat {
  /** Registra como el dueño de la barbería (el número que escribe ya se comprobó que es el suyo). */
  casos: {
    opciones(barberiaId: string): Promise<OpcionesCitaRapida | null>;
    registrar(barberiaId: string, datos: DatosCitaRapida): Promise<CitaRapidaDto>;
  };
  directorio: Pick<DirectorioBarberias, "telefonoDueno">;
  registro: Pick<RegistroMensajes, "botonesEnviados">;
  ids: GeneradorId;
}

/** Lo pendiente vale 10 minutos: después hay que volver a pedirlo. */
const VIGENCIA_MS = 10 * 60_000;
/** WhatsApp muestra hasta 10 filas por lista (una va para «Cancelar»). */
const MAX_OPCIONES = 9;

/**
 * «Registra un corte de 30 Bs de Diego» (texto o nota de voz ya pasada a texto). Solo el dueño.
 * Pregunta lo que falta en orden (servicio, monto, barbero) y guarda al tocar «Registrar».
 */
export class CitaRapidaChat {
  constructor(private readonly d: DependenciasCitaRapidaChat) {}

  /** La respuesta, o null si el mensaje no es de una cita rápida (lo atiende el resto del bot). */
  async atender(barberia: BarberiaMensajeria, mensaje: MensajeEntrante, clave: ClaveAtencion, ahora: Date): Promise<MensajeSaliente | null> {
    const boton = mensaje.botonId ?? undefined;
    if (boton && !boton.startsWith("cr")) return null;
    if (await this.d.directorio.telefonoDueno(barberia.id) !== mensaje.telefono) {
      return boton ? { tipo: "texto", texto: "Solo el dueño puede registrar citas rápidas." } : null;
    }

    if (leerBotonCancelarCitaRapida(boton)) return { tipo: "texto", texto: "Listo, no registré nada." };
    const confirmado = leerBotonConfirmarCitaRapida(boton);
    if (confirmado) return this.registrar(barberia, confirmado);

    const opciones = await this.d.casos.opciones(barberia.id);
    if (!opciones) return null;
    let pedido: PedidoCitaRapida;
    const tocado = leerBotonCitaRapida(boton);
    if (tocado) {
      pedido = tocado;
    } else if (!boton && mensaje.texto) {
      const normalizado = normalizarFrase(mensaje.texto);
      const leido = leerCitaRapida(normalizado, opciones.servicios, opciones.barberos);
      const pendiente = await this.pendiente(clave, mensaje, ahora);
      const nuevo = Object.keys(leido).length > 0;
      // Sin nada pendiente, solo si lo pide; con algo pendiente, solo si aporta datos (si no, es otra consulta).
      if (pendiente ? !nuevo && !pideCitaRapida(normalizado) : !pideCitaRapida(normalizado)) return null;
      pedido = juntarPedido(pendiente ?? {}, leido);
    } else {
      return null;
    }
    // Un servicio o barbero que ya no está activo se vuelve a preguntar.
    if (pedido.servicioId && !opciones.servicios.some((s) => s.id === pedido.servicioId)) delete pedido.servicioId;
    if (pedido.barberoId && !opciones.barberos.some((b) => b.id === pedido.barberoId)) delete pedido.barberoId;
    return this.preguntar(pedido, opciones);
  }

  private preguntar(pedido: PedidoCitaRapida, opciones: OpcionesCitaRapida): MensajeSaliente {
    const dinero = (c: number) => Dinero.deCentavos(c, opciones.moneda).formatear();
    const cancelar = { id: idBotonCancelarCitaRapida(pedido), titulo: "Cancelar" };
    const servicio = opciones.servicios.find((s) => s.id === pedido.servicioId);
    switch (faltaEnCitaRapida(pedido)) {
      case "servicio": {
        if (!opciones.servicios.length) return { tipo: "texto", texto: "La barbería no tiene servicios activos. Agrégalos en el panel." };
        const lista = opciones.servicios.slice(0, MAX_OPCIONES);
        return { tipo: "lista", cuerpo: "Perfecto, registremos una cita rápida. ¿Qué servicio fue?", textoBoton: "Elegir servicio",
          ...(opciones.servicios.length > MAX_OPCIONES ? { pie: "Si no está en la lista, escríbeme su nombre." } : {}),
          secciones: [{ titulo: "Servicios", filas: [
            ...lista.map((s) => ({ id: idBotonCitaRapida({ ...pedido, servicioId: s.id }), titulo: corto(s.nombre, 24), descripcion: `Precio de lista ${dinero(s.precioCentavos)}` })),
            { ...cancelar, titulo: "Cancelar" },
          ] }] };
      }
      case "monto":
        return { tipo: "botones", cuerpo: `*${servicio!.nombre}*. ¿Cuánto pagó el cliente? Escríbeme el monto (ej. 30) o toca el precio de lista.`,
          botones: [{ id: idBotonCitaRapida({ ...pedido, montoCentavos: servicio!.precioCentavos }), titulo: corto(dinero(servicio!.precioCentavos), 20) }, cancelar] };
      case "barbero": {
        if (!opciones.barberos.length) return { tipo: "texto", texto: "La barbería no tiene barberos activos. Agrégalos en el panel." };
        return { tipo: "lista", cuerpo: `*${servicio!.nombre}* · ${dinero(pedido.montoCentavos!)}. ¿Qué barbero lo hizo?`, textoBoton: "Elegir barbero",
          ...(opciones.barberos.length > MAX_OPCIONES ? { pie: "Si no está en la lista, escríbeme su nombre." } : {}),
          secciones: [{ titulo: "Barberos", filas: [
            ...opciones.barberos.slice(0, MAX_OPCIONES).map((b) => ({ id: idBotonCitaRapida({ ...pedido, barberoId: b.id }), titulo: corto(b.nombre, 24) })),
            cancelar,
          ] }] };
      }
      case null: {
        const completo = pedido as Required<PedidoCitaRapida>;
        const barbero = opciones.barberos.find((b) => b.id === completo.barberoId)!;
        return { tipo: "botones",
          cuerpo: `¿Registro esta cita rápida?\n\n• Servicio: *${servicio!.nombre}*\n• Monto: *${dinero(completo.montoCentavos)}*\n• Barbero: *${barbero.nombre}*\n\nCliente de paso. La comisión se reparte según el acuerdo de ${barbero.nombre.split(/\s+/)[0]}.`,
          pie: "Si algo está mal, escríbeme el dato correcto.",
          botones: [{ id: idBotonConfirmarCitaRapida(this.d.ids.nuevo(), completo), titulo: "Registrar" }, cancelar] };
      }
    }
  }

  private async registrar(barberia: BarberiaMensajeria, p: Required<PedidoCitaRapida> & { idUnico: string }): Promise<MensajeSaliente> {
    try {
      const r = await this.d.casos.registrar(barberia.id, { servicioId: p.servicioId, barberoId: p.barberoId, montoCentavos: p.montoCentavos, reservaId: p.idUnico });
      const comision = r.comisionCentavos > 0 ? ` A ${r.barbero.split(/\s+/)[0]} le toca ${r.comisionTexto} (${r.porcentajeComision} %).` : "";
      const caja = r.enCaja ? "Ya está en la caja" : "La caja estaba cerrada: entra en la próxima que abras";
      return { tipo: "texto", texto: `✅ Registrado: ${r.servicio} · ${r.cobradoTexto} · ${r.barbero}.${comision}\n${caja} y en los pagos del equipo.` };
    } catch (error) {
      if (error instanceof ErrorConflicto) return { tipo: "texto", texto: "Esa cita rápida ya estaba registrada." };
      if (error instanceof ErrorDominio) return { tipo: "texto", texto: `No pude registrarla: ${error.message}. Vuelve a pedírmela.` };
      throw error;
    }
  }

  /** Lo que se sabía en la última pregunta del bot (su «Cancelar» lo lleva), si fue hace menos de 10 minutos. */
  private async pendiente(clave: ClaveAtencion, mensaje: MensajeEntrante, ahora: Date): Promise<PedidoCitaRapida | null> {
    // Meta redondea a segundos: nunca se toma una pregunta enviada después del mensaje.
    const hasta = new Date(Math.min(+ahora, +mensaje.recibidoEn + 999));
    const ids = await this.d.registro.botonesEnviados?.(clave, new Date(+ahora - VIGENCIA_MS), hasta) ?? [];
    for (const id of ids) {
      const pedido = leerBotonCancelarCitaRapida(id);
      if (pedido) return pedido;
    }
    return null;
  }
}

function corto(texto: string, max: number): string {
  return [...texto].length <= max ? texto : `${[...texto].slice(0, max - 1).join("")}…`;
}
