import type { Reloj } from "../../../../compartido/aplicacion/puertos/reloj.js";
import type { DatosTareaReservaCreada } from "../../../../compartido/aplicacion/tareas/tareas-reserva.js";
import { dentroDeVentana } from "../../dominio/calculos/ventana-conversacion.js";
import * as textos from "../../dominio/mensajes/textos.js";
import type { ConfigMensajeria } from "../dto/config-mensajeria.js";
import type { ResultadoAviso } from "../dto/resultado-aviso.dto.js";
import type { DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { GeneradorTarjetas } from "../puertos/generador-tarjetas.js";
import type { ProgramadorAvisos } from "../puertos/programador-avisos.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import { armarAviso, reservaVigente } from "../servicios/armar-aviso.js";
import type { EnviadorMensajes } from "../servicios/enviador-mensajes.js";

export interface DependenciasNotificar {
  directorio: DirectorioBarberias;
  reservas: ReservasCliente;
  registro: RegistroMensajes;
  tarjetas: GeneradorTarjetas;
  programador: ProgramadorAvisos;
  enviador: EnviadorMensajes;
  reloj: Reloj;
  config: ConfigMensajeria;
}

/**
 * Tras crear una reserva: programa el recordatorio y envía la tarjeta con botones Confirmar / Cancelar.
 *
 * Anti-spam: solo se escribe a quien alguna vez escribió a la barbería. Así nadie puede usar la web
 * para que el sistema envíe mensajes a un número ajeno.
 */
export class NotificarReservaCreada {
  constructor(private readonly d: DependenciasNotificar) {}

  async ejecutar({ barberiaId, reservaId }: DatosTareaReservaCreada): Promise<ResultadoAviso> {
    const [barberia, reserva] = await Promise.all([
      this.d.directorio.porId(barberiaId),
      this.d.reservas.obtener(barberiaId, reservaId),
    ]);
    if (!barberia || !reserva) return { resultado: "no-encontrado" };
    if (!reservaVigente(reserva)) return { resultado: "reserva-no-vigente" };

    await this.programarRecordatorio(barberiaId, reserva.id, reserva.inicio);

    if (!barberia.phoneNumberId) return { resultado: "sin-numero-whatsapp" };
    const ultimo = await this.d.registro.ultimoEntrante(barberiaId, reserva.telefono);
    if (!ultimo) return { resultado: "cliente-nunca-escribio" };

    const aviso = armarAviso(barberia, reserva);
    const plantilla = this.d.config.plantillas.confirmacion;

    if (!dentroDeVentana(ultimo, this.d.reloj.ahora())) {
      if (!plantilla) return { resultado: "fuera-de-ventana-sin-plantilla" };
      await this.d.enviador.enviar(barberia, reserva.telefono, {
        tipo: "plantilla",
        nombre: plantilla,
        idioma: this.d.config.plantillas.idioma,
        parametros: textos.parametrosPlantilla(aviso),
      });
      return { resultado: "plantilla-enviada" };
    }

    // La imagen es un plus: si no se puede generar, se envía igual el mensaje con los botones.
    let imagen: Uint8Array | undefined;
    let errorImagen: unknown;
    try {
      imagen = await this.d.tarjetas.generar({ aviso, temaId: barberia.temaId, colorPrimario: barberia.colorPrimario });
    } catch (error) {
      errorImagen = error;
    }
    await this.d.enviador.enviar(barberia, reserva.telefono, textos.confirmacionReserva(aviso, imagen));
    return imagen ? { resultado: "enviado" } : { resultado: "enviado-sin-imagen", detalle: errorImagen };
  }

  private async programarRecordatorio(barberiaId: string, reservaId: string, inicio: Date): Promise<void> {
    const cuando = new Date(inicio.getTime() - this.d.config.horasRecordatorio * 3_600_000);
    if (cuando <= this.d.reloj.ahora()) return; // la cita es muy pronto: no hace falta recordarla
    await this.d.programador.programarRecordatorio({ barberiaId, reservaId, inicio }, cuando);
  }
}
