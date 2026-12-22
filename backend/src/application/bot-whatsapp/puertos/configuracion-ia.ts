import type { Actor } from "../../compartido/seguridad/actor.js";

import type { ProveedorIa, ProveedorConversacion } from "./catalogo-modelos-ia.js";
export { MODELOS_IA } from "./catalogo-modelos-ia.js";
export type { ProveedorIa } from "./catalogo-modelos-ia.js";
import type { MotivoReglasIa } from "./proteccion-chat-whatsapp.js";

export const LIMITES_SEGURIDAD_CHAT = {
  mensajesMinuto: 5, consultasClienteDia: 30, maxCaracteres: 1000, salidaMaxima: 300, memoriaMensajes: 10, memoriaHoras: 24, pausaAbusoMinutos: 15,
};
export const LIMITES_ESTILO_IA = { personalidad: 1000, promptPersonalizado: 2000 } as const;

export const AJUSTES_IA = {
  activa: false, proveedor: "reglas" as ProveedorIa,
  nombre: "", tono: "cercano", saludo: "", personalidad: "", promptPersonalizado: "", longitud: "breve", emojis: false,
  solicitudesDia: 60, solicitudesMes: 600, tokensDia: 80000, tokensMes: 800000,
  ...LIMITES_SEGURIDAD_CHAT,
};
export type AjustesIa = typeof AJUSTES_IA;
export type AjustesSinProveedorIa = Partial<Omit<AjustesIa, "proveedor" | "activa">>;

export interface CredencialIa {
  modelo: string | null;
  claveCifrada: string | null;
  cuentaId: string | null;
  verificada: boolean;
  datosReales: boolean;
  bloqueoHasta: Date | null;
  ultimoError: string | null;
}
export const CREDENCIAL_VACIA: CredencialIa = {
  modelo: null, claveCifrada: null, cuentaId: null, verificada: false, datosReales: false, bloqueoHasta: null, ultimoError: null,
};

export interface ConfiguracionIa extends AjustesIa, CredencialIa {
  version: number;
}

export interface ConfiguracionesIa {
  leer(barberiaId: string, proveedor?: ProveedorIa): Promise<ConfiguracionIa | null>;
  listarCredenciales(barberiaId: string): Promise<(CredencialIa & { proveedor: ProveedorConversacion })[]>;
  seleccionar(barberiaId: string, version: number, proveedor: ProveedorIa, modelo: string | null, actor: Actor): Promise<void>;
  actualizar(barberiaId: string, version: number, datos: Partial<Omit<ConfiguracionIa, "version">>,
    actor: Actor, accion: string, destino?: ProveedorConversacion): Promise<void>;
  reservarPrueba(barberiaId: string, version: number, fecha: Date, actor: Actor, proveedor: ProveedorConversacion): Promise<void>;
  resultadoPrueba(barberiaId: string, version: number, proveedor: ProveedorConversacion, resultado: { verificada?: boolean; error?: MotivoReglasIa }): Promise<void>;
  bloquear(barberiaId: string, version: number, proveedor: ProveedorConversacion, hasta: Date, error: MotivoReglasIa): Promise<void>;
}

export interface CifradoCredencialIa {
  cifrar(clave: string, ambito: string): string;
  descifrar(cifrada: string, ambito: string): string;
}
