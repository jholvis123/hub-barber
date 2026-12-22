import type { Actor } from "../../compartido/seguridad/actor.js";

export const MODELOS_IA = { reglas: null, gemini: "gemini-3.5-flash-lite", openai: "gpt-6-luna", deepseek: "deepseek-flash" } as const;
export type ProveedorIa = keyof typeof MODELOS_IA;

export const LIMITES_SEGURIDAD_CHAT = {
  mensajesMinuto: 5, consultasClienteDia: 30, maxCaracteres: 1000, salidaMaxima: 300, memoriaMensajes: 10, memoriaHoras: 24, pausaAbusoMinutos: 15,
};

export const AJUSTES_IA = {
  activa: false, proveedor: "reglas" as ProveedorIa,
  nombre: "", tono: "cercano", saludo: "", personalidad: "", promptPersonalizado: "", longitud: "breve", emojis: false,
  solicitudesDia: 60, solicitudesMes: 600, tokensDia: 80000, tokensMes: 800000,
  ...LIMITES_SEGURIDAD_CHAT,
};
export type AjustesIa = typeof AJUSTES_IA;

export interface ConfiguracionIa extends AjustesIa {
  version: number;
  claveCifrada: string | null;
  verificada: boolean;
  datosReales: boolean;
  bloqueoHasta: Date | null;
}

export interface ConfiguracionesIa {
  leer(barberiaId: string): Promise<ConfiguracionIa | null>;
  actualizar(barberiaId: string, version: number, datos: Partial<Omit<ConfiguracionIa, "version">>,
    actor: Actor, accion: string): Promise<void>;
  reservarPrueba(barberiaId: string, version: number, fecha: Date, actor: Actor): Promise<void>;
  resultadoPrueba(barberiaId: string, version: number, verificada: boolean): Promise<void>;
  bloquear(barberiaId: string, version: number, hasta: Date): Promise<void>;
}

export interface CifradoCredencialIa {
  cifrar(clave: string, ambito: string): string;
  descifrar(cifrada: string, ambito: string): string;
}
