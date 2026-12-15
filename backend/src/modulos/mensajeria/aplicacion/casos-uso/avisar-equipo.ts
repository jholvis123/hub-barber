import type { Reloj } from "../../../../compartido/aplicacion/puertos/reloj.js";
import type { DatosTareaAvisoEquipo } from "../../../../compartido/aplicacion/tareas/tareas-reserva.js";
import { dentroDeVentana } from "../../dominio/calculos/ventana-conversacion.js";
import * as textos from "../../dominio/mensajes/textos.js";
import type { ConfigMensajeria } from "../dto/config-mensajeria.js";
import type { ResultadoAviso } from "../dto/resultado-aviso.dto.js";
import type { BarberiaMensajeria, ContactoEquipo, DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { EstadoReservaAviso, ReservaParaAviso, ReservasCliente } from "../puertos/reservas-cliente.js";
import { armarAviso } from "../servicios/armar-aviso.js";
import type { EnviadorMensajes } from "../servicios/enviador-mensajes.js";

export interface DependenciasAvisarEquipo {
  directorio: DirectorioBarberias;
  reservas: ReservasCliente;
  registro: RegistroMensajes;
  enviador: EnviadorMensajes;
  reloj: Reloj;
  config: ConfigMensajeria;
}

/** Estados en los que el aviso todavía cuenta algo cierto (si la tarea llega tarde, la cita pudo cambiar). */
const ESTADOS_VALIDOS: Record<DatosTareaAvisoEquipo["evento"], EstadoReservaAviso[]> = {
  creada: ["PENDIENTE", "CONFIRMADA"],
  confirmada: ["CONFIRMADA"],
  cancelada: ["CANCELADA"],
};

type Resultado = ResultadoAviso["resultado"];

/**
 * Avisa por WhatsApp al barbero de la cita y al dueño que una cita se creó, o que el cliente
 * la confirmó o la canceló. Sale del número de WhatsApp de la barbería.
 *
 * Regla de WhatsApp: a cada uno se le escribe libremente solo si escribió al número de la barbería
 * en las últimas 24 h; si no, hace falta la plantilla aprobada (WHATSAPP_PLANTILLA_EQUIPO).
 */
export class AvisarEquipo {
  constructor(private readonly d: DependenciasAvisarEquipo) {}

  async ejecutar({ barberiaId, reservaId, evento }: DatosTareaAvisoEquipo): Promise<ResultadoAviso> {
    const [barberia, reserva] = await Promise.all([
      this.d.directorio.porId(barberiaId),
      this.d.reservas.obtener(barberiaId, reservaId),
    ]);
    if (!barberia || !reserva) return { resultado: "no-encontrado" };
    if (!ESTADOS_VALIDOS[evento].includes(reserva.estado) || reserva.inicio <= this.d.reloj.ahora()) {
      return { resultado: "reserva-no-vigente" };
    }
    if (!barberia.phoneNumberId) return { resultado: "sin-numero-whatsapp" };

    const contactos = await this.d.directorio.contactosEquipo(barberiaId, reserva.barberoId);
    if (contactos.length === 0) return { resultado: "sin-equipo" };

    // Si fallan todos, se relanza para que la cola reintente (nadie recibió nada, no hay duplicados).
    // Si falla solo uno, no se reintenta: el otro ya recibió su aviso y lo recibiría dos veces.
    // El fallo queda en el log como advertencia.
    const destinatarios: NonNullable<ResultadoAviso["destinatarios"]> = [];
    let primerError: unknown = null;
    for (const contacto of contactos) {
      try {
        destinatarios.push({ rol: contacto.rol, resultado: await this.avisar(barberia, reserva, evento, contacto) });
      } catch (error) {
        primerError ??= error;
        destinatarios.push({ rol: contacto.rol, resultado: "error-envio" });
      }
    }
    if (primerError && destinatarios.every((d) => d.resultado === "error-envio")) throw primerError;

    const algunoEnviado = destinatarios.some((d) => d.resultado === "enviado" || d.resultado === "plantilla-enviada");
    return {
      resultado: algunoEnviado ? "enviado" : destinatarios[0]!.resultado,
      destinatarios,
      ...(primerError ? { detalle: primerError } : {}),
    };
  }

  private async avisar(
    barberia: BarberiaMensajeria,
    reserva: ReservaParaAviso,
    evento: DatosTareaAvisoEquipo["evento"],
    contacto: ContactoEquipo,
  ): Promise<Resultado> {
    const aviso = armarAviso(barberia, reserva);
    const ultimo = await this.d.registro.ultimoEntrante(barberia.id, contacto.telefono);

    if (dentroDeVentana(ultimo, this.d.reloj.ahora())) {
      await this.d.enviador.enviar(barberia, contacto.telefono, textos.avisoEquipo(evento, aviso, reserva.telefono));
      return "enviado";
    }

    const plantilla = this.d.config.plantillas.equipo;
    if (!plantilla) return "fuera-de-ventana-sin-plantilla";
    await this.d.enviador.enviar(barberia, contacto.telefono, {
      tipo: "plantilla",
      nombre: plantilla,
      idioma: this.d.config.plantillas.idioma,
      parametros: textos.parametrosPlantillaEquipo(evento, aviso, reserva.telefono),
    });
    return "plantilla-enviada";
  }
}
