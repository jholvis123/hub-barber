import type { ConfigMensajeria } from "./config-mensajeria.js";

export const FUNCIONES_WHATSAPP = ["servicios", "barberos", "horarios", "reservas", "cancelaciones", "avisarCliente", "avisarBarbero", "avisarDueno"] as const;
export type FuncionWhatsapp = typeof FUNCIONES_WHATSAPP[number];

export interface AjustesWhatsapp {
  chatbot: boolean;
  bienvenida: string;
  funciones: Record<FuncionWhatsapp, boolean>;
  plantillas: ConfigMensajeria["plantillas"];
}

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
  ajustes: AjustesWhatsapp;
}

export interface ConexionesWhatsapp {
  porBarberia(barberiaId: string): Promise<ConexionWhatsapp | null>;
  porNumero(phoneNumberId: string): Promise<ConexionWhatsapp | null>;
  guardarAjustes(barberiaId: string, ajustes: AjustesWhatsapp): Promise<void>;
  conectar(barberiaId: string, datos: DatosConexionWhatsapp, verificadaEn: Date): Promise<void>;
  revocar(barberiaId: string, fecha: Date): Promise<void>;
}

/** El adaptador resuelve y comprueba la credencial en el servidor, sin devolverla al caso de uso. */
export interface VerificadorConexionWhatsapp {
  verificar(barberiaId: string, datos: DatosConexionWhatsapp): Promise<void>;
}

/** Punto de entrada del futuro Embedded Signup; no se invoca hasta que exista el proveedor. */
export interface AutorizadorWhatsapp {
  completar(barberiaId: string, codigo: string, estado: string): Promise<DatosConexionWhatsapp>;
}

export const AJUSTES_WHATSAPP: AjustesWhatsapp = {
  chatbot: false,
  bienvenida: "",
  funciones: {
    servicios: true, barberos: true, horarios: true, reservas: true, cancelaciones: true,
    avisarCliente: true, avisarBarbero: true, avisarDueno: true,
  },
  plantillas: { idioma: "es", confirmacion: null, recordatorio: null, cancelacion: null, equipo: null, cierreCaja: null },
};

export function conexionVigente(conexion: Pick<ConexionWhatsapp, "phoneNumberId" | "verificadaEn" | "revocadaEn" | "expiraEn">, ahora: Date): boolean {
  return !!conexion.phoneNumberId && !!conexion.verificadaEn && !conexion.revocadaEn &&
    (!conexion.expiraEn || conexion.expiraEn > ahora);
}
