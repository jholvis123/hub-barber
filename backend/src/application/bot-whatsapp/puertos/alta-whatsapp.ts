import type { DatosConexionWhatsapp } from "./conexiones-whatsapp.js";
import type { ConsentimientoCoex } from "./sincronizacion-coex.js";

export interface AmbitoAltaWhatsapp {
  barberiaId: string;
  sesionId: string;
}

export interface FlowWhatsapp {
  wabaId: string;
  phoneNumberId: string;
  coexistencia: boolean;
}

export type SeleccionWhatsapp = Omit<FlowWhatsapp, "phoneNumberId"> & { phoneNumberId?: string };

export interface AutorizacionWhatsapp extends DatosConexionWhatsapp {
  token: string;
  coexistencia: boolean;
  registrada: boolean;
  coexistenciaAceptadaEn?: Date | null;
  consentimiento?: ConsentimientoCoex;
}

export interface AutorizadorWhatsapp {
  autorizar(codigo: string, flujo: SeleccionWhatsapp, ahora: Date): Promise<AutorizacionWhatsapp>;
  activar(datos: AutorizacionWhatsapp, pin?: string): Promise<"verificada" | "pin-requerido">;
  comprobar(flujo: FlowWhatsapp, token: string, ahora: Date): Promise<void>;
  desuscribir(wabaId: string, token: string, phoneNumberId: string): Promise<"desconectada" | "compartida">;
}

export interface IntentosAltaWhatsapp {
  iniciar(ambito: AmbitoAltaWhatsapp, ahora: Date): Promise<string>;
  consumir(ambito: AmbitoAltaWhatsapp, estado: string, codigo: string, ahora: Date): Promise<boolean>;
  guardar(ambito: AmbitoAltaWhatsapp, estado: string, datos: AutorizacionWhatsapp, ahora: Date): Promise<boolean>;
  conAutorizacion<T>(ambito: AmbitoAltaWhatsapp, estado: string, ahora: Date, ejecutar: (datos: AutorizacionWhatsapp) => Promise<T>): Promise<T>;
  cerrar(ambito: AmbitoAltaWhatsapp, estado: string, ahora: Date, procesando?: boolean): Promise<void>;
}

export interface VinculosMetaWhatsapp {
  vincular(barberiaId: string, datos: AutorizacionWhatsapp, ahora: Date, activar: () => Promise<"verificada" | "pin-requerido">,
    migrarManual: boolean): Promise<"verificada" | "pin-requerido">;
  desvincular(barberiaId: string, ahora: Date, desuscribir: AutorizadorWhatsapp["desuscribir"]): Promise<"desconectada" | "pendiente-meta" | "compartida">;
}
