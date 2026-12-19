import type { CanalWhatsapp } from "../../../application/bot-whatsapp/puertos/canal-whatsapp.js";
import type { MensajeSaliente } from "../../../application/bot-whatsapp/mensajes/mensaje-saliente.js";
import { conexionVigente, type ConexionesWhatsapp, type DatosConexionWhatsapp, type VerificadorConexionWhatsapp } from "../../../application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import { CanalWhatsappCloud, ErrorWhatsapp } from "./canal-whatsapp-cloud.js";

/** La referencia se deriva de ambos identificadores; ningún usuario puede seleccionar otra variable. */
export function referenciaTokenWhatsapp(barberiaId: string, phoneNumberId: string): string {
  return `WHATSAPP_CONN_${barberiaId.replaceAll("-", "_")}_${phoneNumberId}`.toUpperCase();
}

export class CanalWhatsappPorBarberia implements CanalWhatsapp, VerificadorConexionWhatsapp {
  constructor(
    private readonly conexiones: Pick<ConexionesWhatsapp, "porNumero">,
    private readonly versionApi: string,
    private readonly legado: { barberiaId: string; token: string; simulado: CanalWhatsapp | null },
    private readonly secreto: (referencia: string) => string | undefined,
    private readonly tokenMeta?: (barberiaId: string, phoneNumberId: string) => Promise<string | null>,
  ) {}

  private credencial(barberiaId: string, phoneNumberId: string) {
    const token = this.secreto(referenciaTokenWhatsapp(barberiaId, phoneNumberId));
    if (!token) throw new ErrorReglaNegocio("No se provisionó un token para esa barbería y ese número");
    return new CanalWhatsappCloud({ token, versionApi: this.versionApi });
  }

  async verificar(barberiaId: string, datos: DatosConexionWhatsapp) {
    try {
      await this.credencial(barberiaId, datos.phoneNumberId).verificarNumero(datos.phoneNumberId, datos.numero);
    } catch (error) {
      if (error instanceof ErrorReglaNegocio) throw error;
      const codigo = error instanceof ErrorWhatsapp && error.codigoMeta ? ` (código ${error.codigoMeta})` : "";
      throw new ErrorReglaNegocio(`No se pudo verificar el número y la credencial en Meta${codigo}`);
    }
  }

  async enviar(phoneNumberId: string, para: string, mensaje: MensajeSaliente, barberiaId?: string) {
    const conexion = await this.conexiones.porNumero(phoneNumberId);
    if (conexion) {
      if (conexion.barberiaId !== barberiaId || !conexionVigente(conexion, new Date())) {
        throw new ErrorReglaNegocio("La conexión de WhatsApp no está autorizada para este envío");
      }
      if (conexion.origen === "meta") {
        const token = await this.tokenMeta?.(conexion.barberiaId, phoneNumberId);
        if (!token) throw new ErrorReglaNegocio("La autorización de Meta ya no está disponible");
        return new CanalWhatsappCloud({ token, versionApi: this.versionApi }).enviar(phoneNumberId, para, mensaje);
      }
      return this.credencial(conexion.barberiaId, phoneNumberId).enviar(phoneNumberId, para, mensaje);
    }
    if (this.legado.token && barberiaId === this.legado.barberiaId) {
      return new CanalWhatsappCloud({ token: this.legado.token, versionApi: this.versionApi }).enviar(phoneNumberId, para, mensaje);
    }
    if (!this.legado.token && this.legado.simulado) return this.legado.simulado.enviar(phoneNumberId, para, mensaje);
    throw new ErrorReglaNegocio("No hay una conexión de WhatsApp autorizada para esta barbería");
  }
}
