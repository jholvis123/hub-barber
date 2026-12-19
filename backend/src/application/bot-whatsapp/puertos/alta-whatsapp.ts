import type { DatosConexionWhatsapp } from "./conexiones-whatsapp.js";

export interface AmbitoAltaWhatsapp {
  barberiaId: string;
  sesionId: string;
}

export interface FlowWhatsapp {
  wabaId: string;
  phoneNumberId: string;
  coexistencia: boolean;
}

export interface AutorizacionWhatsapp extends DatosConexionWhatsapp {
  token: string;
  coexistencia: boolean;
  registrada: boolean;
}

export interface AutorizadorWhatsapp {
  autorizar(codigo: string, flujo: FlowWhatsapp, ahora: Date): Promise<AutorizacionWhatsapp>;
  activar(datos: AutorizacionWhatsapp, pin?: string): Promise<void>;
  desuscribir(wabaId: string, token: string): Promise<void>;
}

export interface IntentosAltaWhatsapp {
  iniciar(ambito: AmbitoAltaWhatsapp, ahora: Date): Promise<string>;
  consumir(ambito: AmbitoAltaWhatsapp, estado: string, codigo: string, ahora: Date): Promise<boolean>;
}

export interface VinculosMetaWhatsapp {
  vincular(barberiaId: string, datos: AutorizacionWhatsapp, ahora: Date, activar: () => Promise<void>): Promise<void>;
  desvincular(barberiaId: string, ahora: Date, desuscribir: AutorizadorWhatsapp["desuscribir"]): Promise<"desconectada" | "pendiente-meta">;
}
