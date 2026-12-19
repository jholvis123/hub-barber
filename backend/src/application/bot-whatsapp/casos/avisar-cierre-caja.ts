import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { DatosTareaCierreCaja } from "../../compartido/mensajeria/tareas-caja.js";
import { dentroDeVentana } from "../mensajes/ventana-conversacion.js";
import { cierreCaja, parametrosPlantillaCierreCaja } from "../mensajes/textos-caja.js";
import type { ResultadoAviso } from "../dto/resultado-aviso.dto.js";
import { plantillasDe, type ConfigMensajeria } from "../puertos/config-mensajeria.js";
import { numeroParaVentana, type DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { ResumenesCaja } from "../puertos/resumenes-caja.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";

export interface DependenciasAvisarCierreCaja {
  directorio: Pick<DirectorioBarberias, "porId" | "telefonoDueno">;
  resumenes: ResumenesCaja;
  registro: RegistroMensajes;
  enviador: EnviadorMensajes;
  reloj: Reloj;
  config: ConfigMensajeria;
}

/** Le manda al dueño el resumen de la caja que se acaba de cerrar. */
export class AvisarCierreCaja {
  constructor(private readonly d: DependenciasAvisarCierreCaja) {}

  async ejecutar({ barberiaId, cajaId }: DatosTareaCierreCaja): Promise<ResultadoAviso> {
    const [barberia, resumen] = await Promise.all([this.d.directorio.porId(barberiaId), this.d.resumenes.resumen(barberiaId, cajaId)]);
    if (!barberia || !resumen) return { resultado: "no-encontrado" };
    // Si la reabrieron antes de que saliera el aviso, el resumen ya no es cierto.
    if (!resumen.cerradaEn) return { resultado: "reserva-no-vigente" };
    if (!barberia.phoneNumberId) return { resultado: "sin-numero-whatsapp" };
    if (barberia.ajustesWhatsapp?.funciones.avisarDueno === false) return { resultado: "aviso-desactivado" };
    const telefono = await this.d.directorio.telefonoDueno(barberiaId);
    if (!telefono) return { resultado: "sin-equipo" };

    const ultimo = await this.d.registro.ultimoEntrante(barberia.id, telefono, numeroParaVentana(barberia));
    if (dentroDeVentana(ultimo, this.d.reloj.ahora())) {
      await this.d.enviador.enviar(barberia, telefono, cierreCaja(resumen));
      return { resultado: "enviado" };
    }
    const plantillas = plantillasDe(barberia, this.d.config);
    const plantilla = plantillas.cierreCaja;
    if (!plantilla) return { resultado: "fuera-de-ventana-sin-plantilla" };
    await this.d.enviador.enviar(barberia, telefono, {
      tipo: "plantilla",
      nombre: plantilla,
      idioma: plantillas.idioma,
      parametros: parametrosPlantillaCierreCaja(resumen),
    });
    return { resultado: "plantilla-enviada" };
  }
}
