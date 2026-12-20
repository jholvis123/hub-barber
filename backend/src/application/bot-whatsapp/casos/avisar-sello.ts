import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { DatosTareaSelloSumado } from "../../compartido/mensajeria/tareas-fidelidad.js";
import { dentroDeVentana } from "../mensajes/ventana-conversacion.js";
import { parametrosPlantillaSellos, selloSumado } from "../mensajes/textos-sellos.js";
import type { ResultadoAviso } from "../dto/resultado-aviso.dto.js";
import { plantillasDe, type ConfigMensajeria } from "../puertos/config-mensajeria.js";
import { numeroParaVentana, type DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { TarjetasClientes } from "../puertos/tarjetas-clientes.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";

export interface DependenciasAvisarSello {
  directorio: Pick<DirectorioBarberias, "porId">;
  tarjetas: TarjetasClientes;
  registro: RegistroMensajes;
  enviador: EnviadorMensajes;
  reloj: Reloj;
  config: ConfigMensajeria;
}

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
      await this.d.enviador.enviar(barberia, tarjeta.telefono, selloSumado(tarjeta, barberia.nombre));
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
}
