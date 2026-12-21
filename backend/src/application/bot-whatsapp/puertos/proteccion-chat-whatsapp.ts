import type { ClaveAtencion } from "./atencion-whatsapp.js";
import type { RechazoCupoIa } from "./consumo-ia.js";
import type { ErrorProveedorIa, MotivoSalidaIa } from "./interpretador-conversacion.js";

export type MotivoBloqueoChat = "frecuencia" | "longitud" | "concurrencia" | "pausa" | "abuso" | "cuota-cliente" | "cuota-barberia" | "politica";
export type ImpedimentoIa = "datos-reales-desactivados" | "cifrado-no-configurado" | "ia-inactiva" |
  "proveedor-reglas" | "sin-clave" | "sin-verificar" | "sin-aprobacion" | "descifrado" | "pausa-proveedor";
export type MotivoReglasIa = ImpedimentoIa | RechazoCupoIa | ErrorProveedorIa["codigo"] | MotivoSalidaIa |
  "contexto" | "configuracion-cambio" | "sin-interpretacion" | "error-interno" | "numero-equipo" | "sin-telefono" |
  "comando-local" | "sin-texto" | "redaccion-no-fundamentada";
export type AdmisionChat = { operacion: string; memoriaMensajes: number } | { avisar: boolean; motivo: MotivoBloqueoChat };

export interface ProteccionChatWhatsapp {
  admitir(clave: ClaveAtencion, longitud: number, ahora: Date): Promise<AdmisionChat>;
  liberar(clave: ClaveAtencion, operacion: string): Promise<void>;
  vigente(clave: ClaveAtencion, operacion: string, ahora: Date): Promise<boolean>;
  avisarCupo(clave: ClaveAtencion, operacion: string, ahora: Date): Promise<boolean>;
  registrar(barberiaId: string, motivo: MotivoBloqueoChat | `reglas:${MotivoReglasIa}`, ahora: Date): Promise<void>;
}
