import type { Reloj } from "../../../compartido/contratos/reloj.js";
import type { DatosTareaRecordatorio } from "../../../compartido/contratos/tareas-reserva.js";
import { dentroDeVentana } from "../reglas/ventana-conversacion.js";
import * as textos from "../reglas/textos.js";
import type { ConfigMensajeria } from "../contratos/config-mensajeria.js";
import type { ResultadoAviso } from "../contratos/resultado-aviso.dto.js";
import type { DirectorioBarberias } from "../contratos/directorio-barberias.js";
import type { RegistroMensajes } from "../contratos/registro-mensajes.js";
import type { ReservasCliente } from "../contratos/reservas-cliente.js";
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

/** Recordatorio antes de la cita. Se descarta si la reserva se canceló, se movió o ya pasó. */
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

    const ultimo = await this.d.registro.ultimoEntrante(barberiaId, reserva.telefono);
    if (!ultimo) return { resultado: "cliente-nunca-escribio" };

    const aviso = armarAviso(barberia, reserva);
    if (dentroDeVentana(ultimo, ahora)) {
      await this.d.enviador.enviar(barberia, reserva.telefono, textos.recordatorio(aviso));
      return { resultado: "enviado" };
    }

    const plantilla = this.d.config.plantillas.recordatorio;
    if (!plantilla) return { resultado: "fuera-de-ventana-sin-plantilla" };
    await this.d.enviador.enviar(barberia, reserva.telefono, {
      tipo: "plantilla",
      nombre: plantilla,
      idioma: this.d.config.plantillas.idioma,
      parametros: textos.parametrosPlantilla(aviso),
    });
    return { resultado: "plantilla-enviada" };
  }
}
