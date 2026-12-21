import type { ClaveAtencion } from "./atencion-whatsapp.js";

export type MotivoBloqueoChat = "frecuencia" | "longitud" | "concurrencia" | "pausa" | "abuso" | "cuota-cliente" | "cuota-barberia" | "politica";
export type AdmisionChat = { operacion: string; memoriaMensajes: number } | { avisar: boolean; motivo: MotivoBloqueoChat };

export interface ProteccionChatWhatsapp {
  admitir(clave: ClaveAtencion, longitud: number, ahora: Date): Promise<AdmisionChat>;
  liberar(clave: ClaveAtencion, operacion: string): Promise<void>;
  vigente(clave: ClaveAtencion, operacion: string, ahora: Date): Promise<boolean>;
  avisarCupo(clave: ClaveAtencion, operacion: string, ahora: Date): Promise<boolean>;
  registrar(barberiaId: string, motivo: MotivoBloqueoChat, ahora: Date): Promise<void>;
}
