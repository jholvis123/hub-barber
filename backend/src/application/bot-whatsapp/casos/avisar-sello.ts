import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { DatosTareaSelloSumado } from "../../compartido/mensajeria/tareas-fidelidad.js";
import { dentroDeVentana } from "../mensajes/ventana-conversacion.js";
import type { DibujarTarjetaSellos } from "../../fidelidad/puertos/imagen-tarjeta-sellos.js";
import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import { parametrosPlantillaSellos, selloSumado, textoSelloSumado } from "../mensajes/textos-sellos.js";
import type { ResultadoAviso } from "../dto/resultado-aviso.dto.js";
import { plantillasDe, type ConfigMensajeria } from "../puertos/config-mensajeria.js";
import { numeroParaVentana, type BarberiaMensajeria, type DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { TarjetaClienteAviso, TarjetasClientes } from "../puertos/tarjetas-clientes.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";

export interface DependenciasAvisarSello {
  directorio: Pick<DirectorioBarberias, "porId">;
  tarjetas: TarjetasClientes;
  registro: RegistroMensajes;
  enviador: EnviadorMensajes;
  reloj: Reloj;
  config: ConfigMensajeria;
  /** Dibuja la tarjeta: sin esto el aviso va solo en texto. */
  dibujar?: DibujarTarjetaSellos;
  /** Enlace para reservar la próxima visita, que va como botón bajo la tarjeta. */
  enlaceReserva?: (barberia: BarberiaMensajeria, telefono: string, nombre: string | null) => Promise<string>;
}

export const TEXTO_BOTON_RESERVAR_SELLOS = "Reservar mi cita";

/** Le dice al cliente cuántos sellos lleva (o que su próxima visita tiene premio). */
export class AvisarSello {
  constructor(private readonly d: DependenciasAvisarSello) {}

  async ejecutar({ barberiaId, clienteId }: DatosTareaSelloSumado): Promise<ResultadoAviso> {
    const [barberia, tarjeta] = await Promise.all([this.d.directorio.porId(barberiaId), this.d.tarjetas.tarjeta(barberiaId, clienteId)]);
    if (!barberia || !tarjeta) return { resultado: "no-encontrado" };
    if (!barberia.phoneNumberId) return { resultado: "sin-numero-whatsapp" };
    if (barberia.ajustesWhatsapp?.funciones.avisarCliente === false) return { resultado: "aviso-desactivado" };

    const ultimo = await this.d.registro.ultimoEntrante(barberia.id, tarjeta.telefono, numeroParaVentana(barberia));
    if (dentroDeVentana(ultimo, this.d.reloj.ahora())) {
      await this.d.enviador.enviar(barberia, tarjeta.telefono, await this.mensaje(barberia, tarjeta));
      return { resultado: "enviado" };
    }
    const plantillas = plantillasDe(barberia, this.d.config);
    const plantilla = plantillas.sellos;
    if (!plantilla) return { resultado: "fuera-de-ventana-sin-plantilla" };
    await this.d.enviador.enviar(barberia, tarjeta.telefono, {
      tipo: "plantilla",
      nombre: plantilla,
      idioma: plantillas.idioma,
      parametros: parametrosPlantillaSellos(tarjeta, barberia.nombre),
    });
    return { resultado: "plantilla-enviada" };
  }

  /** La tarjeta como imagen con el texto debajo y el botón de reservar; si no se puede dibujar, solo el texto. */
  private async mensaje(barberia: BarberiaMensajeria, tarjeta: TarjetaClienteAviso): Promise<MensajeSaliente> {
    if (!this.d.dibujar || barberia.ajustesWhatsapp?.presentacion?.imagenes === "ninguna") return selloSumado(tarjeta, barberia.nombre);
    const imagen = await this.d.dibujar({
      barberia: barberia.nombre, sellos: tarjeta.sellos, meta: tarjeta.meta, premio: tarjeta.premio, premioListo: tarjeta.premioListo,
    }).catch(() => null);
    if (!imagen) return selloSumado(tarjeta, barberia.nombre);
    const cuerpo = textoSelloSumado(tarjeta, barberia.nombre, true);
    const url = await this.d.enlaceReserva?.(barberia, tarjeta.telefono, tarjeta.nombre).catch(() => null);
    return url ? { tipo: "enlace", cuerpo, textoBoton: TEXTO_BOTON_RESERVAR_SELLOS, url, imagen } : { tipo: "imagen", cuerpo, imagen };
  }
}
