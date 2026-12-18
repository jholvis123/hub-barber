import type { FirmadorEnlaces } from "../../../../compartido/aplicacion/puertos/firmador-enlaces.js";
import { ErrorReglaNegocio } from "../../../../compartido/dominio/errores/error-dominio.js";
import { interpretarMensaje } from "../../dominio/calculos/interpretar-mensaje.js";
import * as textos from "../../dominio/mensajes/textos.js";
import type { MensajeEntrante } from "../../dominio/objetos-valor/mensaje-entrante.js";
import type { ConfigMensajeria } from "../dto/config-mensajeria.js";
import type { BarberiaMensajeria, DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import { armarAviso, enlaceReserva } from "../servicios/armar-aviso.js";
import type { EnviadorMensajes } from "../servicios/enviador-mensajes.js";

export type ResultadoAtencion =
  | "barberia-desconocida"
  | "duplicado"
  | "invitacion-enviada"
  | "equipo-saludado"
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
}

/**
 * El bot: responde cada mensaje que llega al WhatsApp de una barbería.
 * - "Confirmar" / "Cancelar" (botones de la tarjeta) -> cambia la reserva, solo si es del mismo teléfono.
 * - Cualquier otra cosa -> envía el enlace personal para reservar.
 *   Si escribe el barbero o el dueño, en cambio, se le confirma que recibe los avisos de citas.
 *   Ese mensaje además abre la ventana de 24 h en la que se le puede escribir sin plantilla.
 */
export class AtenderMensajeEntrante {
  constructor(private readonly d: DependenciasAtender) {}

  async ejecutar(mensaje: MensajeEntrante): Promise<ResultadoAtencion> {
    const barberia = await this.d.directorio.porPhoneNumberId(mensaje.phoneNumberId);
    if (!barberia) return "barberia-desconocida";

    const esNuevo = await this.d.registro.registrarEntrante(barberia.id, mensaje);
    if (!esNuevo) return "duplicado";

    const intencion = interpretarMensaje(mensaje);
    if (intencion.tipo === "reservar") {
      if (await this.d.directorio.esDelEquipo(barberia.id, mensaje.telefono)) {
        await this.d.enviador.enviar(barberia, mensaje.telefono, textos.bienvenidaEquipo(barberia.nombre));
        return "equipo-saludado";
      }
      return this.invitar(barberia, mensaje);
    }
    return this.cambiarReserva(barberia, mensaje, intencion.tipo, intencion.reservaId);
  }

  private async invitar(barberia: BarberiaMensajeria, mensaje: MensajeEntrante): Promise<ResultadoAtencion> {
    const url = await this.urlInvitacion(barberia, mensaje);
    await this.d.enviador.enviar(
      barberia,
      mensaje.telefono,
      textos.invitacionReserva({ nombreBarberia: barberia.nombre, nombreCliente: mensaje.nombrePerfil, url }),
    );
    return "invitacion-enviada";
  }

  private async cambiarReserva(
    barberia: BarberiaMensajeria,
    mensaje: MensajeEntrante,
    accion: "confirmar" | "cancelar",
    reservaId: string,
  ): Promise<ResultadoAtencion> {
    const reserva = await this.d.reservas.obtener(barberia.id, reservaId);
    // Solo el dueño de la reserva puede cambiarla: el teléfono lo garantiza WhatsApp.
    if (!reserva || reserva.telefono !== mensaje.telefono) {
      await this.d.enviador.enviar(barberia, mensaje.telefono, textos.reservaNoEncontrada());
      return "reserva-no-encontrada";
    }

    try {
      if (accion === "confirmar") await this.d.reservas.confirmar(barberia.id, reservaId);
      else await this.d.reservas.cancelar(barberia.id, reservaId);
    } catch (error) {
      if (!(error instanceof ErrorReglaNegocio)) throw error;
      await this.d.enviador.enviar(barberia, mensaje.telefono, textos.reservaNoModificable());
      return "reserva-no-modificable";
    }

    if (accion === "confirmar") {
      await this.d.enviador.enviar(barberia, mensaje.telefono, textos.reservaConfirmada(armarAviso(barberia, reserva)));
      return "confirmada";
    }
    const url = await this.urlInvitacion(barberia, { ...mensaje, nombrePerfil: reserva.nombreCliente ?? mensaje.nombrePerfil });
    await this.d.enviador.enviar(barberia, mensaje.telefono, textos.reservaCancelada({ url }));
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
