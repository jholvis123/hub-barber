import type { ConfigMensajeria } from "./config-mensajeria.js";
import type { EstadoSincronizacion } from "./sincronizacion-coex.js";

export const FUNCIONES_WHATSAPP = ["servicios", "barberos", "horarios", "reservas", "cancelaciones", "avisarCliente", "avisarBarbero", "avisarDueno"] as const;
export type FuncionWhatsapp = typeof FUNCIONES_WHATSAPP[number];

export interface AjustesWhatsapp {
  chatbot: boolean;
  botHabilitado?: boolean;
  recordatorios?: boolean;
  horasRecordatorio?: number | null;
  atencionHumana?: boolean;
  modalidad?: "automatica" | "manual" | "mixta";
  pausaMinutos?: 15 | 30 | 60 | null;
  bienvenida: string;
  funciones: Record<FuncionWhatsapp, boolean>;
  plantillas: ConfigMensajeria["plantillas"];
  /** Cómo se ven las respuestas del bot. Sin este ajuste, se usan botones y fotos (el valor por defecto). */
  presentacion?: PresentacionWhatsapp;
  /**
   * Por defecto las reservas nuevas se hacen en la web: el bot manda el enlace personal.
   * Con true, el bot guía la reserva completa dentro del chat.
   */
  reservarEnChat?: boolean;
}

export type PresentacionWhatsapp = {
  /** Botones y listas de WhatsApp en lugar de comandos escritos. */
  interactivos: boolean;
  /** "todas": fotos del local y de los servicios; "tarjeta": solo la tarjeta de la cita; "ninguna": sin fotos. */
  imagenes: "todas" | "tarjeta" | "ninguna";
};

export interface DatosConexionWhatsapp {
  phoneNumberId: string;
  wabaId: string;
  numero: string;
  expiraEn: Date | null;
}

export interface ConexionWhatsapp {
  id: string;
  barberiaId: string;
  phoneNumberId: string | null;
  wabaId: string | null;
  numero: string | null;
  expiraEn: Date | null;
  verificadaEn: Date | null;
  revocadaEn: Date | null;
  origen?: "manual" | "meta";
  coexistencia?: boolean;
  suspendidaMetaEn?: Date | null;
  sincronizacionCoex?: EstadoSincronizacion | null;
  desuscripcionPendiente?: boolean;
  credencialGuardada?: boolean;
  ajustes: AjustesWhatsapp;
}

export interface ConexionesWhatsapp {
  porBarberia(barberiaId: string): Promise<ConexionWhatsapp | null>;
  porNumero(phoneNumberId: string): Promise<ConexionWhatsapp | null>;
  guardarAjustes(barberiaId: string, ajustes: AjustesWhatsapp): Promise<void>;
  conectar(barberiaId: string, datos: DatosConexionWhatsapp, verificadaEn: Date, token?: string): Promise<void>;
  revocar(barberiaId: string, fecha: Date): Promise<void>;
}

/** El adaptador resuelve y comprueba la credencial en el servidor, sin devolverla al caso de uso. */
export interface VerificadorConexionWhatsapp {
  verificar(barberiaId: string, datos: DatosConexionWhatsapp, token?: string): Promise<void>;
}

export const AJUSTES_WHATSAPP: AjustesWhatsapp = {
  chatbot: false,
  atencionHumana: false,
  bienvenida: "",
  funciones: {
    servicios: true, barberos: true, horarios: true, reservas: true, cancelaciones: true,
    avisarCliente: true, avisarBarbero: true, avisarDueno: true,
  },
  plantillas: { idioma: "es", confirmacion: null, recordatorio: null, cancelacion: null, equipo: null, cierreCaja: null, sellos: null },
  // El diseño con botones y fotos viene encendido; cada barbería puede apagarlo en el panel.
  presentacion: { interactivos: true, imagenes: "todas" },
};

export function conexionVigente(conexion: Pick<ConexionWhatsapp, "phoneNumberId" | "verificadaEn" | "revocadaEn" | "expiraEn" | "suspendidaMetaEn">, ahora: Date): boolean {
  return !!conexion.phoneNumberId && !!conexion.verificadaEn && !conexion.revocadaEn && !conexion.suspendidaMetaEn &&
    (!conexion.expiraEn || conexion.expiraEn > ahora);
}
