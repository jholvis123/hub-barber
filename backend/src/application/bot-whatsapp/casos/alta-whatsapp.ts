import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { AmbitoAltaWhatsapp, AutorizadorWhatsapp, FlowWhatsapp, IntentosAltaWhatsapp, VinculosMetaWhatsapp } from "../puertos/alta-whatsapp.js";

export class AltaWhatsapp {
  constructor(
    private readonly meta: AutorizadorWhatsapp,
    private readonly intentos: IntentosAltaWhatsapp,
    private readonly vinculos: VinculosMetaWhatsapp,
    private readonly reloj: Reloj,
  ) {}

  async iniciar(ambito: AmbitoAltaWhatsapp) {
    return { estado: await this.intentos.iniciar(ambito, this.reloj.ahora()) };
  }

  async completar(ambito: AmbitoAltaWhatsapp, entrada: FlowWhatsapp & { codigo: string; estado: string; pin?: string }) {
    const ahora = this.reloj.ahora();
    if (!await this.intentos.consumir(ambito, entrada.estado, entrada.codigo, ahora)) {
      throw new ErrorReglaNegocio("La autorización expiró, ya se usó o corresponde a otra sesión. Abre de nuevo la ventana de Meta.");
    }
    const datos = await this.meta.autorizar(entrada.codigo, entrada, ahora);
    if (!datos.registrada && !entrada.pin) throw new ErrorReglaNegocio("Meta requiere un PIN de verificación en dos pasos para registrar el número.");
    await this.vinculos.vincular(ambito.barberiaId, datos, ahora, () => this.meta.activar(datos, entrada.pin));
  }

  desconectar(barberiaId: string) {
    return this.vinculos.desvincular(barberiaId, this.reloj.ahora(), (wabaId, token) => this.meta.desuscribir(wabaId, token));
  }
}
