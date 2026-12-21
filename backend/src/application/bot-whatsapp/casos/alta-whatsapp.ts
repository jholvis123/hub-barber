import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { AmbitoAltaWhatsapp, AutorizadorWhatsapp, FlowWhatsapp, IntentosAltaWhatsapp, SeleccionWhatsapp, VinculosMetaWhatsapp } from "../puertos/alta-whatsapp.js";
import type { ConsentimientoCoex } from "../puertos/sincronizacion-coex.js";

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

  async completar(ambito: AmbitoAltaWhatsapp, entrada: SeleccionWhatsapp & { codigo: string; estado: string; pin?: string; consentimiento?: ConsentimientoCoex }, migrarManual: boolean) {
    const ahora = this.reloj.ahora();
    if (entrada.coexistencia && !entrada.consentimiento) throw new ErrorReglaNegocio("Elige cómo se compartirán contactos e historial antes de conectar.");
    if (!await this.intentos.consumir(ambito, entrada.estado, entrada.codigo, ahora)) {
      throw new ErrorReglaNegocio("La autorización expiró, ya se usó o corresponde a otra sesión. Abre de nuevo la ventana de Meta.");
    }
    const datos = await this.meta.autorizar(entrada.codigo, entrada, ahora);
    if (!await this.intentos.guardar(ambito, entrada.estado, {
      ...datos, coexistenciaAceptadaEn: datos.coexistencia ? ahora : null, consentimiento: datos.coexistencia ? entrada.consentimiento : undefined,
    }, this.reloj.ahora())) {
      throw new ErrorReglaNegocio("La autorización ya no está disponible. Vuelve a abrir Meta.");
    }
    return this.reintentar(ambito, entrada.estado, migrarManual, entrada.pin);
  }

  reintentar(ambito: AmbitoAltaWhatsapp, estado: string, migrarManual: boolean, pin?: string) {
    const ahora = this.reloj.ahora();
    return this.intentos.conAutorizacion(ambito, estado, ahora, async (datos) => {
      if (datos.expiraEn && datos.expiraEn <= ahora) throw new ErrorReglaNegocio("La autorización de Meta venció. Vuelve a conectar.");
      const resultado = await this.vinculos.vincular(ambito.barberiaId, datos, ahora, () => this.meta.activar(datos, pin), migrarManual);
      if (resultado === "verificada") await this.intentos.cerrar(ambito, estado, this.reloj.ahora(), true);
      return resultado;
    });
  }

  cancelar(ambito: AmbitoAltaWhatsapp, estado: string) {
    return this.intentos.cerrar(ambito, estado, this.reloj.ahora());
  }

  comprobar(flujo: FlowWhatsapp, token: string) {
    return this.meta.comprobar(flujo, token, this.reloj.ahora());
  }

  desconectar(barberiaId: string) {
    return this.vinculos.desvincular(barberiaId, this.reloj.ahora(), (wabaId, token, phoneNumberId) => this.meta.desuscribir(wabaId, token, phoneNumberId));
  }
}
