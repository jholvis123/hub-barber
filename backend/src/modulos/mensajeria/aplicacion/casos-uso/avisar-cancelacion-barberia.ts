import type { FirmadorEnlaces } from "../../../../compartido/aplicacion/puertos/firmador-enlaces.js";
import type { Reloj } from "../../../../compartido/aplicacion/puertos/reloj.js";
import type { DatosTareaCancelacionBarberia } from "../../../../compartido/aplicacion/tareas/tareas-reserva.js";
import { dentroDeVentana } from "../../dominio/calculos/ventana-conversacion.js";
import * as textos from "../../dominio/mensajes/textos.js";
import type { ConfigMensajeria } from "../dto/config-mensajeria.js";
import type { ResultadoAviso } from "../dto/resultado-aviso.dto.js";
import type { DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import { armarAviso, enlaceReserva } from "../servicios/armar-aviso.js";
import type { EnviadorMensajes } from "../servicios/enviador-mensajes.js";

export interface DependenciasAvisoCancelacion {
  directorio: DirectorioBarberias;
  reservas: ReservasCliente;
  registro: RegistroMensajes;
  firmador: FirmadorEnlaces;
  enviador: EnviadorMensajes;
  reloj: Reloj;
  config: ConfigMensajeria;
}

/**
 * La barbería canceló una cita desde el panel: se le avisa al cliente con un enlace para elegir otra hora.
 *
 * Mismas reglas anti-spam que los demás avisos: solo a quien escribió alguna vez a la barbería.
 * Fuera de la ventana de 24 h de WhatsApp solo se puede escribir con plantilla; si no hay, no se envía
 * y el panel ya le recordó a la barbería avisarle a mano.
 */
export class AvisarCancelacionBarberia {
  constructor(private readonly d: DependenciasAvisoCancelacion) {}

  async ejecutar({ barberiaId, reservaId }: DatosTareaCancelacionBarberia): Promise<ResultadoAviso> {
    const [barberia, reserva] = await Promise.all([
      this.d.directorio.porId(barberiaId),
      this.d.reservas.obtener(barberiaId, reservaId),
    ]);
    if (!barberia || !reserva) return { resultado: "no-encontrado" };
    // Si la tarea llega tarde y la cita ya pasó, el aviso no sirve de nada.
    if (reserva.estado !== "CANCELADA" || reserva.inicio <= this.d.reloj.ahora()) return { resultado: "reserva-no-vigente" };
    if (!barberia.phoneNumberId) return { resultado: "sin-numero-whatsapp" };

    const ultimo = await this.d.registro.ultimoEntrante(barberiaId, reserva.telefono);
    if (!ultimo) return { resultado: "cliente-nunca-escribio" };

    const aviso = armarAviso(barberia, reserva);
    if (!dentroDeVentana(ultimo, this.d.reloj.ahora())) {
      const plantilla = this.d.config.plantillas.cancelacion;
      if (!plantilla) return { resultado: "fuera-de-ventana-sin-plantilla" };
      await this.d.enviador.enviar(barberia, reserva.telefono, {
        tipo: "plantilla",
        nombre: plantilla,
        idioma: this.d.config.plantillas.idioma,
        parametros: textos.parametrosPlantilla(aviso),
      });
      return { resultado: "plantilla-enviada" };
    }

    const token = await this.d.firmador.firmarInvitacion({ barberiaId, telefono: reserva.telefono, nombre: reserva.nombreCliente });
    const url = enlaceReserva(this.d.config.urlFrontend, barberia.slug, token);
    await this.d.enviador.enviar(barberia, reserva.telefono, textos.canceladaPorBarberia(aviso, url));
    return { resultado: "enviado" };
  }
}
