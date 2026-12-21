import type { FirmadorEnlaces } from "../../compartido/puertos/firmador-enlaces.js";
import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import { interpretarMensaje } from "../mensajes/interpretar-mensaje.js";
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
import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";

type ResponderChat = (mensaje: MensajeSaliente) => Promise<boolean>;

export type ResultadoAtencion =
  | "barberia-desconocida"
  | "duplicado"
  | "atencion-humana"
  | "invitacion-enviada"
  | "equipo-saludado"
  | "conversacion-atendida"
  | "cancelacion-desactivada"
  | "confirmada"
  | "cancelada"
  | "reserva-no-encontrada"
  | "reserva-no-modificable";

export interface DependenciasAtender {
  directorio: DirectorioBarberias;
  registro: RegistroMensajes;
  reservas: ReservasCliente;
  firmador: FirmadorEnlaces;
  enviador: EnviadorMensajes;
  config: Pick<ConfigMensajeria, "urlFrontend">;
  conversar?: ConversarWhatsapp;
  atencion?: AtencionWhatsapp;
}

/** El bot: responde cada mensaje que llega al WhatsApp de una barbería. */
export class AtenderMensajeEntrante {
  constructor(private readonly d: DependenciasAtender) {}

  async ejecutar(mensaje: MensajeEntrante): Promise<ResultadoAtencion> {
    const barberia = await this.d.directorio.porPhoneNumberId(mensaje.phoneNumberId);
    if (!barberia || (barberia.messagingAccountId && barberia.messagingAccountId !== mensaje.messagingAccountId)) return "barberia-desconocida";

    const ambito = { barberiaId: barberia.id, phoneNumberId: mensaje.phoneNumberId, destinatario: mensaje.telefono };
    const destinatario = await this.d.atencion?.identificar(ambito, mensaje.bsuid) ?? mensaje.telefono;
    const esNuevo = await this.d.registro.registrarEntrante(barberia.id, { ...mensaje, telefono: destinatario });
    if (!esNuevo) return "duplicado";
    if (!this.d.atencion && barberia.ajustesWhatsapp?.atencionHumana) return "atencion-humana";
    const clave = { ...ambito, destinatario };
    const revision = await this.d.atencion?.iniciar(clave, barberia, mensaje.texto ?? "");
    if (revision === null) return "atencion-humana";
    const responder: ResponderChat = (saliente) => {
      const enviar = () => this.d.enviador.enviar(barberia, destinatario, saliente);
      return this.d.atencion && revision !== undefined
        ? this.d.atencion.automatico(clave, revision, barberia.messagingAccountId, enviar) : enviar();
    };
    if (!mensaje.telefono.startsWith("+")) {
      const texto = `Para reservar o consultar una cita, entra a ${new URL(`/${barberia.slug}`, this.d.config.urlFrontend).href} o escribe «quiero hablar con una persona».`;
      return await responder({ tipo: "texto", texto }) ? "invitacion-enviada" : "atencion-humana";
    }

    const intencion = interpretarMensaje(mensaje);
    if (intencion.tipo === "reservar") {
      if (await this.d.directorio.esDelEquipo(barberia.id, mensaje.telefono)) {
        return await responder(textos.bienvenidaEquipo(barberia.nombre)) ? "equipo-saludado" : "atencion-humana";
      }
      if (this.d.conversar && barberia.ajustesWhatsapp?.chatbot) {
        const respuesta = await this.d.conversar.ejecutar({
          barberiaId: barberia.id, slug: barberia.slug, canal: `meta:${mensaje.phoneNumberId}`,
          interlocutor: mensaje.telefono, telefono: mensaje.telefono, nombre: mensaje.nombrePerfil,
          texto: mensaje.texto ?? "", ajustes: barberia.ajustesWhatsapp,
        });
        const actual = await this.d.directorio.porPhoneNumberId(mensaje.phoneNumberId);
        if (actual?.id !== barberia.id || actual.messagingAccountId !== barberia.messagingAccountId || actual.ajustesWhatsapp?.atencionHumana) {
          return "atencion-humana";
        }
        if (respuesta.abrirWeb) return this.invitar(barberia, mensaje, responder);
        return await responder({ tipo: "texto", texto: respuesta.texto }) ? "conversacion-atendida" : "atencion-humana";
      }
      return this.invitar(barberia, mensaje, responder);
    }
    if (intencion.tipo === "cancelar" && barberia.ajustesWhatsapp?.funciones.cancelaciones === false) {
      await responder({ tipo: "texto", texto: "La cancelación por chat está desactivada. Contacta con la barbería." });
      return "cancelacion-desactivada";
    }
    return this.cambiarReserva(barberia, mensaje, intencion.tipo, intencion.reservaId, responder);
  }

  private async invitar(barberia: BarberiaMensajeria, mensaje: MensajeEntrante, responder: ResponderChat): Promise<ResultadoAtencion> {
    const url = await this.urlInvitacion(barberia, mensaje);
    return await responder(textos.invitacionReserva({ nombreBarberia: barberia.nombre, nombreCliente: mensaje.nombrePerfil, url }))
      ? "invitacion-enviada" : "atencion-humana";
  }

  private async cambiarReserva(
    barberia: BarberiaMensajeria,
    mensaje: MensajeEntrante,
    accion: "confirmar" | "cancelar",
    reservaId: string,
    responder: ResponderChat,
  ): Promise<ResultadoAtencion> {
    const reserva = await this.d.reservas.obtener(barberia.id, reservaId);
    // Solo el dueño de la reserva puede cambiarla: el teléfono lo garantiza WhatsApp.
    if (!reserva || reserva.telefono !== mensaje.telefono) {
      await responder(textos.reservaNoEncontrada());
      return "reserva-no-encontrada";
    }

    try {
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
