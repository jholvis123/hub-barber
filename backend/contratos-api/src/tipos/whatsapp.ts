export interface AjustesWhatsappAdmin {
  chatbot: boolean;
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
  };
}

export interface WhatsappAdmin {
  estado: "pendiente" | "verificada" | "expirada" | "revocada";
  phoneNumberId: string | null;
  wabaId: string | null;
  numero: string | null;
  expiraEn: string | null;
  verificadaEn: string | null;
  ajustes: AjustesWhatsappAdmin;
  simuladorDisponible: boolean;
  origen: "manual" | "meta";
  coexistencia: boolean;
  desuscripcionPendiente: boolean;
  altaMeta: { configuracion: ConfiguracionAltaMeta | null; pendientes: string[] };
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
}

export interface RespuestaSimuladorWhatsapp {
  texto: string;
  paso: string;
  abrirWeb: boolean;
  motor: MotorWhatsappAdmin;
  fallback?: "sin-credencial" | "limite" | "sin-interpretacion" | "error-proveedor";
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
