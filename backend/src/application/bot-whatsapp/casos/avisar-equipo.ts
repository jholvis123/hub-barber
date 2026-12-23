import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { DatosTareaAvisoEquipo } from "../../compartido/mensajeria/tareas-reserva.js";
import { enviarDentroDeVentana } from "../mensajes/ventana-conversacion.js";
import * as textos from "../mensajes/textos.js";
import { comoTexto } from "../mensajes/mensaje-saliente.js";
import { plantillasDe, type ConfigMensajeria } from "../puertos/config-mensajeria.js";
import type { ResultadoAviso } from "../dto/resultado-aviso.dto.js";
import { numeroParaVentana, type BarberiaMensajeria, type ContactoEquipo, type DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { EstadoReservaAviso, ReservaParaAviso, ReservasCliente } from "../puertos/reservas-cliente.js";
import { armarAviso } from "./armar-aviso.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";

export interface DependenciasAvisarEquipo {
  directorio: DirectorioBarberias;
  reservas: ReservasCliente;
  registro: RegistroMensajes;
  enviador: EnviadorMensajes;
  reloj: Reloj;
  config: ConfigMensajeria;
}

/** Estados en los que el aviso sigue siendo cierto. */
const ESTADOS_VALIDOS: Record<DatosTareaAvisoEquipo["evento"], EstadoReservaAviso[]> = {
  creada: ["PENDIENTE", "CONFIRMADA"],
  confirmada: ["CONFIRMADA"],
  cancelada: ["CANCELADA"],
  pagada: ["CONFIRMADA"],
};

type Resultado = ResultadoAviso["resultado"];

/** Avisa al barbero y al dueño de una cita nueva, confirmada o cancelada. */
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
    // Espera su adelanto: se anuncia cuando el admin lo verifique («pagada»), no antes.
    if (evento === "creada" && (reserva.adelanto?.estado === "esperando" || reserva.adelanto?.estado === "en_revision")) {
      return { resultado: "esperando-adelanto" };
    }

    const contactos = await this.d.directorio.contactosEquipo(barberiaId, reserva.barberoId);
    if (contactos.length === 0) return { resultado: "sin-equipo" };

    // Si fallan todos, se relanza para que la cola reintente (nadie recibió nada, no hay duplicados).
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
    const ultimo = await this.d.registro.ultimoEntrante(barberia.id, contacto.telefono, numeroParaVentana(barberia));

    const envio = await enviarDentroDeVentana(ultimo, this.d.reloj.ahora(), () => {
      const mensaje = textos.avisoEquipo(evento, aviso, reserva.telefono, reserva.estado);
      return this.d.enviador.enviar(barberia, contacto.telefono,
        barberia.ajustesWhatsapp?.presentacion?.interactivos === false ? comoTexto(mensaje) : mensaje);
    });
    if (envio.entregado) return "enviado";

    const plantillas = plantillasDe(barberia, this.d.config);
    const plantilla = plantillas.equipo;
    if (!plantilla) return "fuera-de-ventana-sin-plantilla";
    await this.d.enviador.enviar(barberia, contacto.telefono, {
      tipo: "plantilla",
      nombre: plantilla,
      idioma: plantillas.idioma,
      parametros: textos.parametrosPlantillaEquipo(evento, aviso, reserva.telefono),
    });
    return "plantilla-enviada";
  }
}
