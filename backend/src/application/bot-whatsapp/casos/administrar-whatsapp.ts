import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import { AJUSTES_WHATSAPP, type AjustesWhatsapp, type ConexionesWhatsapp, type DatosConexionWhatsapp, type VerificadorConexionWhatsapp } from "../puertos/conexiones-whatsapp.js";

export class AdministrarWhatsapp {
  constructor(
    private readonly conexiones: ConexionesWhatsapp,
    private readonly verificador: VerificadorConexionWhatsapp,
    private readonly reloj: Reloj,
  ) {}

  async obtener(barberiaId: string) {
    const conexion = await this.conexiones.porBarberia(barberiaId);
    const estado = conexion?.revocadaEn ? "revocada"
      : conexion?.expiraEn && conexion.expiraEn <= this.reloj.ahora() ? "expirada"
      : conexion?.verificadaEn ? "verificada" : "pendiente";
    return {
      estado, ajustes: conexion?.ajustes ?? AJUSTES_WHATSAPP,
      phoneNumberId: conexion?.phoneNumberId ?? null, wabaId: conexion?.wabaId ?? null, numero: conexion?.numero ?? null,
      expiraEn: conexion?.expiraEn?.toISOString() ?? null,
      verificadaEn: conexion?.verificadaEn?.toISOString() ?? null,
      origen: conexion?.origen ?? "manual",
      coexistencia: conexion?.coexistencia ?? false,
      desuscripcionPendiente: conexion?.desuscripcionPendiente ?? false,
    };
  }

  async guardar(barberiaId: string, ajustes: AjustesWhatsapp) {
    await this.conexiones.guardarAjustes(barberiaId, ajustes);
    return this.obtener(barberiaId);
  }

  async conectar(barberiaId: string, datos: DatosConexionWhatsapp) {
    const ahora = this.reloj.ahora();
    if (datos.expiraEn && datos.expiraEn <= ahora) throw new ErrorReglaNegocio("La credencial ya venció");
    await this.verificador.verificar(barberiaId, datos);
    await this.conexiones.conectar(barberiaId, datos, ahora);
    return this.obtener(barberiaId);
  }

  async revocar(barberiaId: string) {
    await this.conexiones.revocar(barberiaId, this.reloj.ahora());
    return this.obtener(barberiaId);
  }
}
