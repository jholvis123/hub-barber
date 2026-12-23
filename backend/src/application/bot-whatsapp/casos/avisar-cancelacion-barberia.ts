import type { FirmadorEnlaces } from "../../compartido/puertos/firmador-enlaces.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { DatosTareaCancelacionBarberia } from "../../compartido/mensajeria/tareas-reserva.js";
import { enviarDentroDeVentana } from "../mensajes/ventana-conversacion.js";
import * as textos from "../mensajes/textos.js";
import { comoTexto } from "../mensajes/mensaje-saliente.js";
import { plantillasDe, type ConfigMensajeria } from "../puertos/config-mensajeria.js";
import type { ResultadoAviso } from "../dto/resultado-aviso.dto.js";
import { numeroParaVentana, type DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import { armarAviso, enlaceReserva } from "./armar-aviso.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";

export interface DependenciasAvisoCancelacion {
  directorio: DirectorioBarberias;
  reservas: ReservasCliente;
  registro: RegistroMensajes;
  firmador: FirmadorEnlaces;
  enviador: EnviadorMensajes;
  reloj: Reloj;
  config: ConfigMensajeria;
}

/** Avisa al cliente que la barbería canceló su cita. */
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
    if (barberia.ajustesWhatsapp?.funciones.avisarCliente === false) return { resultado: "aviso-desactivado" };

    const ultimo = await this.d.registro.ultimoEntrante(barberiaId, reserva.telefono, numeroParaVentana(barberia));
    if (!ultimo) return { resultado: "cliente-nunca-escribio" };

    const aviso = armarAviso(barberia, reserva);
    const envio = await enviarDentroDeVentana(ultimo, this.d.reloj.ahora(), async () => {
      const token = await this.d.firmador.firmarInvitacion({ barberiaId, telefono: reserva.telefono, nombre: reserva.nombreCliente });
      const url = enlaceReserva(this.d.config.urlFrontend, barberia.slug, token);
      const mensaje = textos.canceladaPorBarberia(aviso, url);
      return this.d.enviador.enviar(barberia, reserva.telefono,
        barberia.ajustesWhatsapp?.presentacion?.interactivos === false ? comoTexto(mensaje) : mensaje);
    });
    if (envio.entregado) return { resultado: "enviado" };
    const plantillas = plantillasDe(barberia, this.d.config);
    const plantilla = plantillas.cancelacion;
    if (!plantilla) return { resultado: "fuera-de-ventana-sin-plantilla" };
    await this.d.enviador.enviar(barberia, reserva.telefono, {
      tipo: "plantilla",
      nombre: plantilla,
      idioma: plantillas.idioma,
      parametros: textos.parametrosPlantilla(aviso),
    });
    return { resultado: "plantilla-enviada" };
  }
}
