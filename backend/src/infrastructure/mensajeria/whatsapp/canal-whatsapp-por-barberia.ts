import type { CanalWhatsapp } from "../../../application/bot-whatsapp/puertos/canal-whatsapp.js";
import type { MensajeSaliente } from "../../../application/bot-whatsapp/mensajes/mensaje-saliente.js";
import { conexionVigente, type ConexionesWhatsapp, type DatosConexionWhatsapp, type VerificadorConexionWhatsapp } from "../../../application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { ErrorConflicto, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import { CanalWhatsappCloud, ErrorWhatsapp } from "./canal-whatsapp-cloud.js";
import type { MediosWhatsapp } from "./medios-whatsapp.js";

function referenciaTokenAnterior(barberiaId: string, phoneNumberId: string): string {
  return `WHATSAPP_CONN_${barberiaId.replaceAll("-", "_").toUpperCase()}_${phoneNumberId}`;
}

interface NumerosWhatsapp extends Pick<ConexionesWhatsapp, "porNumero"> {
  porNumeroLegado(phoneNumberId: string): Promise<{ barberiaId: string; activa: boolean; tieneConexionDedicada: boolean } | null>;
}

export class CanalWhatsappPorBarberia implements CanalWhatsapp, VerificadorConexionWhatsapp {
  constructor(
    private readonly conexiones: NumerosWhatsapp,
    private readonly versionApi: string,
    private readonly legado: { barberiaId: string; token: string; simulado: CanalWhatsapp | null },
    private readonly secreto: (referencia: string) => string | undefined,
    private readonly tokenGuardado?: (barberiaId: string, phoneNumberId: string) => Promise<string | null>,
    private readonly tokenManual?: (barberiaId: string, phoneNumberId: string, wabaId: string) => Promise<string | null>,
    private readonly medios?: MediosWhatsapp,
  ) {}

  private nube(token: string) {
    return new CanalWhatsappCloud({ token, versionApi: this.versionApi, medios: this.medios });
  }

  private credencial(barberiaId: string, phoneNumberId: string) {
    const token = this.secreto(`WHATSAPP_CONN_${phoneNumberId}`)?.trim() ||
      this.secreto(referenciaTokenAnterior(barberiaId, phoneNumberId))?.trim();
    if (!token) throw new ErrorReglaNegocio("No se provisionó un token para esa barbería y ese número");
    return this.nube(token);
  }

  async verificar(barberiaId: string, datos: DatosConexionWhatsapp, nuevoToken?: string) {
    if (!/^\d{5,32}$/.test(datos.phoneNumberId) || !/^\d{5,32}$/.test(datos.wabaId)) {
      throw new ErrorReglaNegocio("El Phone Number ID o Messaging Account ID no es válido");
    }
    const [conexion, legado] = await Promise.all([
      this.conexiones.porNumero(datos.phoneNumberId), this.conexiones.porNumeroLegado(datos.phoneNumberId),
    ]);
    if ((conexion && conexion.barberiaId !== barberiaId) || (legado && legado.barberiaId !== barberiaId)) {
      throw new ErrorConflicto("El número de Meta ya pertenece a otra barbería");
    }
    try {
      const token = nuevoToken ?? await this.tokenManual?.(barberiaId, datos.phoneNumberId, datos.wabaId);
      const canal = token ? this.nube(token) : this.credencial(barberiaId, datos.phoneNumberId);
      await canal.verificarNumero(datos.phoneNumberId, datos.numero);
      if (token) await canal.verificarCuenta(datos.wabaId, datos.phoneNumberId);
    } catch (error) {
      if (error instanceof ErrorReglaNegocio) throw error;
      const codigo = error instanceof ErrorWhatsapp && error.codigoMeta ? ` (código ${error.codigoMeta})` : "";
      throw new ErrorReglaNegocio(`No se pudo verificar el número y la credencial en Meta${codigo}`);
    }
  }

  async enviar(phoneNumberId: string, para: string, mensaje: MensajeSaliente, barberiaId?: string) {
    return (await this.canalPara(phoneNumberId, barberiaId)).enviar(phoneNumberId, para, mensaje);
  }

  async descargar(phoneNumberId: string, mediaId: string, barberiaId?: string) {
    const canal = await this.canalPara(phoneNumberId, barberiaId);
    return canal.descargar ? canal.descargar(phoneNumberId, mediaId) : null;
  }

  async descargarNotaVoz(barberiaId: string, phoneNumberId: string, audioId: string) {
    const canal = await this.canalPara(phoneNumberId, barberiaId);
    return canal instanceof CanalWhatsappCloud ? canal.descargarNotaVoz(phoneNumberId, audioId) : undefined;
  }

  /** El canal autorizado para ese número y esa barbería; lanza si no hay uno. */
  private async canalPara(phoneNumberId: string, barberiaId?: string): Promise<CanalWhatsapp> {
    if (!barberiaId) throw new ErrorReglaNegocio("No hay una conexión de WhatsApp autorizada para esta barbería");
    const conexion = await this.conexiones.porNumero(phoneNumberId);
    if (conexion) {
      if (conexion.barberiaId !== barberiaId || conexion.phoneNumberId !== phoneNumberId ||
          !conexionVigente(conexion, new Date())) {
        throw new ErrorReglaNegocio("La conexión de WhatsApp no está autorizada para este envío");
      }
      if (conexion.origen === "meta" || conexion.credencialGuardada) {
        const token = await this.tokenGuardado?.(conexion.barberiaId, phoneNumberId);
        if (!token) throw new ErrorReglaNegocio("La autorización de Meta ya no está disponible");
        return this.nube(token);
      }
      return this.credencial(conexion.barberiaId, phoneNumberId);
    }
    const legado = await this.conexiones.porNumeroLegado(phoneNumberId);
    if (!legado?.activa || legado.barberiaId !== barberiaId || legado.tieneConexionDedicada) {
      throw new ErrorReglaNegocio("No hay una conexión de WhatsApp autorizada para esta barbería");
    }
    if (this.legado.token && barberiaId === this.legado.barberiaId) return this.nube(this.legado.token);
    if (!this.legado.token && this.legado.simulado) return this.legado.simulado;
    throw new ErrorReglaNegocio("No hay una conexión de WhatsApp autorizada para esta barbería");
  }
}
