import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { DatosTareaReservaCreada } from "../../compartido/mensajeria/tareas-reserva.js";
import { enviarDentroDeVentana } from "../mensajes/ventana-conversacion.js";
import { comoTexto, type MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import * as textos from "../mensajes/textos.js";
import { plantillasDe, type ConfigMensajeria } from "../puertos/config-mensajeria.js";
import type { ResultadoAviso } from "../dto/resultado-aviso.dto.js";
import { numeroParaVentana, type BarberiaMensajeria, type DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { GeneradorTarjetas } from "../puertos/generador-tarjetas.js";
import type { ProgramadorAvisos } from "../puertos/programador-avisos.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { ReservasCliente } from "../puertos/reservas-cliente.js";
import { armarAviso, reservaVigente } from "./armar-aviso.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";

export interface DependenciasNotificar {
  directorio: Pick<DirectorioBarberias, "porId">;
  reservas: ReservasCliente;
  registro: RegistroMensajes;
  tarjetas: GeneradorTarjetas;
  programador: ProgramadorAvisos;
  enviador: EnviadorMensajes;
  reloj: Reloj;
  config: ConfigMensajeria;
  /** El QR del adelanto, si la cita lo espera. */
  adelanto?: { cobroDeReserva(barberia: BarberiaMensajeria, reservaId: string): Promise<MensajeSaliente | null> };
}

/** Programa el recordatorio y envía la tarjeta de la reserva. */
export class NotificarReservaCreada {
  constructor(private readonly d: DependenciasNotificar) {}

  async ejecutar({ barberiaId, reservaId }: DatosTareaReservaCreada): Promise<ResultadoAviso> {
    const [barberia, reserva] = await Promise.all([
      this.d.directorio.porId(barberiaId),
      this.d.reservas.obtener(barberiaId, reservaId),
    ]);
    if (!barberia || !reserva) return { resultado: "no-encontrado" };
    if (!reservaVigente(reserva)) return { resultado: "reserva-no-vigente" };
    if (barberia.ajustesWhatsapp?.funciones.avisarCliente === false) return { resultado: "aviso-desactivado" };

    if (barberia.ajustesWhatsapp?.recordatorios !== false) {
      await this.programarRecordatorio(barberiaId, reserva.id, reserva.inicio,
        barberia.ajustesWhatsapp?.horasRecordatorio ?? this.d.config.horasRecordatorio);
    }

    // Ya confirmada (la reserva se cerró en el chat): la tarjeta solo informa, sin volver a preguntar.
    const confirmada = reserva.estado === "CONFIRMADA";
    if (!barberia.phoneNumberId) return { resultado: confirmada ? "reserva-ya-confirmada" : "sin-numero-whatsapp" };
    const ultimo = await this.d.registro.ultimoEntrante(barberiaId, reserva.telefono, numeroParaVentana(barberia));
    if (!ultimo) return { resultado: confirmada ? "reserva-ya-confirmada" : "cliente-nunca-escribio" };

    const aviso = armarAviso(barberia, reserva);
    const cobro = confirmada ? null : await this.d.adelanto?.cobroDeReserva(barberia, reserva.id) ?? null;
    const envio = await enviarDentroDeVentana(ultimo, this.d.reloj.ahora(), async (): Promise<ResultadoAviso> => {
      // Con adelanto, la tarjeta no lleva «Confirmar»: el QR y el pedido del comprobante.
      if (cobro) {
        await this.d.enviador.enviar(barberia, reserva.telefono, barberia.ajustesWhatsapp?.presentacion?.interactivos === false ? comoTexto(cobro) : cobro);
        return { resultado: "enviado" };
      }
      if (barberia.ajustesWhatsapp?.presentacion?.interactivos === false) {
        await this.d.enviador.enviar(barberia, reserva.telefono, comoTexto(
          confirmada ? textos.citaConfirmada(aviso) : textos.confirmacionReserva(aviso, undefined, false)));
        return { resultado: "enviado" };
      }
      let imagen: Uint8Array | undefined;
      let errorImagen: unknown;
      try {
        imagen = await this.d.tarjetas.generar({ aviso, temaId: barberia.temaId, colorPrimario: barberia.colorPrimario });
      } catch (error) {
        errorImagen = error;
      }
      await this.d.enviador.enviar(barberia, reserva.telefono,
        confirmada ? textos.citaConfirmada(aviso, imagen) : textos.confirmacionReserva(aviso, imagen));
      return imagen ? { resultado: "enviado" } : { resultado: "enviado-sin-imagen", detalle: errorImagen };
    });
    if (envio.entregado) return envio.resultado;
    if (confirmada) return { resultado: "reserva-ya-confirmada" };
    const plantillas = plantillasDe(barberia, this.d.config);
    const plantilla = plantillas.confirmacion;
    if (!plantilla) return { resultado: "fuera-de-ventana-sin-plantilla" };
    await this.d.enviador.enviar(barberia, reserva.telefono, {
      tipo: "plantilla",
      nombre: plantilla,
      idioma: plantillas.idioma,
      parametros: textos.parametrosPlantilla(aviso),
    });
    return { resultado: "plantilla-enviada" };
  }

  private async programarRecordatorio(barberiaId: string, reservaId: string, inicio: Date, horas: number): Promise<void> {
    const cuando = new Date(inicio.getTime() - horas * 3_600_000);
    if (cuando <= this.d.reloj.ahora()) return; // la cita es muy pronto: no hace falta recordarla
    await this.d.programador.programarRecordatorio({ barberiaId, reservaId, inicio }, cuando);
  }
}
