import { ErrorNoAutorizado, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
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
      : conexion?.suspendidaMetaEn ? "suspendida"
      : conexion?.verificadaEn ? "verificada" : "pendiente";
    return {
      estado, ajustes: conexion?.ajustes ?? AJUSTES_WHATSAPP,
      phoneNumberId: conexion?.phoneNumberId ?? null, wabaId: conexion?.wabaId ?? null, numero: conexion?.numero ?? null,
      expiraEn: conexion?.expiraEn?.toISOString() ?? null,
      verificadaEn: conexion?.verificadaEn?.toISOString() ?? null,
      origen: conexion?.origen ?? "manual",
      coexistencia: conexion?.coexistencia ?? false,
      sincronizacion: conexion?.coexistencia ? conexion.sincronizacionCoex ?? { historial: "no-autorizada", contactos: "no-autorizada" } : null,
      desuscripcionPendiente: conexion?.desuscripcionPendiente ?? false,
      credencialGuardada: conexion?.credencialGuardada ?? false,
    };
  }

  async guardar(barberiaId: string, ajustes: AjustesWhatsapp) {
    await this.conexiones.guardarAjustes(barberiaId, ajustes);
    return this.obtener(barberiaId);
  }

  async comprobarManual(barberiaId: string) {
    const conexion = await this.conexiones.porBarberia(barberiaId);
    if (!conexion?.phoneNumberId || !conexion.wabaId || !conexion.numero || conexion.origen !== "manual" ||
        conexion.revocadaEn || (conexion.expiraEn && conexion.expiraEn <= this.reloj.ahora())) {
      throw new ErrorReglaNegocio("No hay una conexión manual vigente. Contacta al administrador de BarberHub.");
    }
    await this.verificador.verificar(barberiaId, { ...conexion, phoneNumberId: conexion.phoneNumberId, wabaId: conexion.wabaId, numero: conexion.numero });
  }

  async conectar(barberiaId: string, datos: DatosConexionWhatsapp, token?: string) {
    const ahora = this.reloj.ahora();
    if (datos.expiraEn && datos.expiraEn <= ahora) throw new ErrorReglaNegocio("La credencial ya venció");
    await this.verificador.verificar(barberiaId, datos, token);
    await this.conexiones.conectar(barberiaId, datos, this.reloj.ahora(), token);
    return this.obtener(barberiaId);
  }

  async revocar(barberiaId: string) {
    await this.conexiones.revocar(barberiaId, this.reloj.ahora());
    return this.obtener(barberiaId);
  }

  async liberar(barberiaId: string, phoneNumberId: string, actor: Actor) {
    if (actor.rol !== "SUPERADMIN") throw new ErrorNoAutorizado("Solo superadmin puede liberar números de WhatsApp.");
    await this.conexiones.liberar(barberiaId, phoneNumberId, actor);
  }
}
