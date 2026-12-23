import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { DatosTareaRecordatorio } from "../../compartido/mensajeria/tareas-reserva.js";
import { enviarDentroDeVentana } from "../mensajes/ventana-conversacion.js";
import * as textos from "../mensajes/textos.js";
import { plantillasDe, type ConfigMensajeria } from "../puertos/config-mensajeria.js";
import type { ResultadoAviso } from "../dto/resultado-aviso.dto.js";
import { numeroParaVentana, type DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import { armarAviso, reservaVigente } from "./armar-aviso.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";

export interface DependenciasRecordatorio {
  directorio: DirectorioBarberias;
  reservas: ReservasCliente;
  registro: RegistroMensajes;
  enviador: EnviadorMensajes;
  reloj: Reloj;
  config: ConfigMensajeria;
}

/** Recordatorio antes de la cita. */
export class EnviarRecordatorio {
  constructor(private readonly d: DependenciasRecordatorio) {}

  async ejecutar({ barberiaId, reservaId, inicio }: DatosTareaRecordatorio): Promise<ResultadoAviso> {
    const [barberia, reserva] = await Promise.all([
      this.d.directorio.porId(barberiaId),
      this.d.reservas.obtener(barberiaId, reservaId),
    ]);
    if (!barberia || !reserva) return { resultado: "no-encontrado" };
    const ahora = this.d.reloj.ahora();
    if (!reservaVigente(reserva) || reserva.inicio <= ahora) return { resultado: "reserva-no-vigente" };
    if (reserva.inicio.toISOString() !== inicio) return { resultado: "reserva-reprogramada" };
    if (!barberia.phoneNumberId) return { resultado: "sin-numero-whatsapp" };
    if (barberia.ajustesWhatsapp?.recordatorios === false || barberia.ajustesWhatsapp?.funciones.avisarCliente === false) return { resultado: "aviso-desactivado" };

    const ultimo = await this.d.registro.ultimoEntrante(barberiaId, reserva.telefono, numeroParaVentana(barberia));
    if (!ultimo) return { resultado: "cliente-nunca-escribio" };

    const aviso = armarAviso(barberia, reserva);
    const ajustes = barberia.ajustesWhatsapp;
    const envio = await enviarDentroDeVentana(ultimo, this.d.reloj.ahora(), () =>
      this.d.enviador.enviar(barberia, reserva.telefono, textos.recordatorio(aviso, {
        interactivos: ajustes?.presentacion?.interactivos !== false,
        cancelar: ajustes?.funciones.cancelaciones !== false,
        reprogramar: !!ajustes?.chatbot && ajustes.funciones.reservas,
      })));
    if (envio.entregado) return { resultado: "enviado" };

    const plantillas = plantillasDe(barberia, this.d.config);
    const plantilla = plantillas.recordatorio;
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
