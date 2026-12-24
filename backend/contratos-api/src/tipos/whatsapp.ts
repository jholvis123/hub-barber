export interface AjustesWhatsappAdmin {
  chatbot: boolean;
  transcribirVoz?: boolean;
  botHabilitado?: boolean;
  recordatorios?: boolean;
  horasRecordatorio?: number | null;
  atencionHumana?: boolean;
  modalidad?: "automatica" | "manual" | "mixta";
  pausaMinutos?: 15 | 30 | 60 | null;
  bienvenida: string;
  funciones: Record<"servicios" | "barberos" | "horarios" | "reservas" | "cancelaciones" | "avisarCliente" | "avisarBarbero" | "avisarDueno", boolean>;
  plantillas: {
    idioma: string;
    confirmacion: string | null;
    recordatorio: string | null;
    cancelacion: string | null;
    equipo: string | null;
    cierreCaja: string | null;
    /** Sello sumado al cliente (tarjeta de sellos). */
    sellos: string | null;
    /** Recordatorio mensual de redes: plantilla de Marketing con imagen y botones. */
    redes?: string | null;
  };
  /** Botones, listas y fotos en las respuestas del bot. Sin él, solo texto. */
  presentacion?: { interactivos: boolean; imagenes: "todas" | "tarjeta" | "ninguna" };
}

export interface PlantillaMetaWhatsapp {
  nombre: string;
  idioma: string;
  estado: string;
  categoria: string;
  parametros: number | null;
  /** "redes": imagen arriba, dos botones de enlace y «No recibir más». */
  forma?: "redes";
}

export interface WhatsappAdmin {
  estado: "pendiente" | "verificada" | "expirada" | "revocada" | "suspendida";
  phoneNumberId: string | null;
  wabaId: string | null;
  numero: string | null;
  expiraEn: string | null;
  verificadaEn: string | null;
  ajustes: AjustesWhatsappAdmin;
  simuladorDisponible: boolean;
  origen: "manual" | "meta";
  coexistencia: boolean;
  sincronizacion?: { contactos: EstadoSincronizacionWhatsapp; historial: EstadoSincronizacionWhatsapp } | null;
  desuscripcionPendiente: boolean;
  credencialGuardada: boolean;
  altaMeta: { configuracion: ConfiguracionAltaMeta | null; pendientes: string[] };
}

export type EstadoSincronizacionWhatsapp =
  "no-autorizada" | "pendiente" | "solicitada" | "recibiendo" | "completada" | "rechazada" | "sin-confirmar";

export interface HiloBandejaWhatsapp {
  id: string;
  cliente: string;
  actividadEn: string;
  solicitada: boolean;
  humana: boolean;
  pausada: boolean;
  pausaHasta: string | null;
}

export interface MensajeBandejaWhatsapp {
  id: string;
  origen: string;
  texto: string;
  fecha: string;
  estado: string | null;
  codigo: number | null;
}

export interface ConfiguracionAltaMeta {
  appId: string;
  configId: string;
  version: string;
  coexistencia: boolean;
}

export interface DatosConexionWhatsappAdmin {
  phoneNumberId: string;
  wabaId: string;
  numero: string;
  expiraEn: string | null;
  token?: string;
}

export interface RespuestaSimuladorWhatsapp {
  texto: string;
  paso: string;
  abrirWeb: boolean;
  motor: MotorWhatsappAdmin;
  fallback?: "sin-credencial" | "limite" | "sin-interpretacion" | "error-proveedor";
  vista?: VistaMensajeWhatsappAdmin;
}

export interface VistaMensajeWhatsappAdmin {
  imagen?: { url: string; alt: string };
  tipoOpciones?: "botones" | "lista";
  opciones: { titulo: string; descripcion?: string }[];
}

export type MotorWhatsappAdmin = "reglas" | "deepseek" | "openai";
export interface SimuladorIaWhatsappAdmin {
  dia: string;
  motorPredeterminado: MotorWhatsappAdmin;
  limites: { solicitudes: number; tokens: number };
  proveedores: Record<Exclude<MotorWhatsappAdmin, "reglas">, { disponible: boolean; modelo: string }>;
  consumo: {
    proveedor: Exclude<MotorWhatsappAdmin, "reglas">;
    solicitudes: number;
    entrada: number;
    salida: number;
    fallos: number;
    reservados: number;
    costoEstimadoUsd: number;
  }[];
}
