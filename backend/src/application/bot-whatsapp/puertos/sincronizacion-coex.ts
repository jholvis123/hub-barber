export const TIPOS_SINCRONIZACION = ["contactos", "historial"] as const;
export type TipoSincronizacion = typeof TIPOS_SINCRONIZACION[number];
export type ConsentimientoCoex = Record<TipoSincronizacion, boolean>;
export type EstadoSync = "no-autorizada" | "pendiente" | "solicitada" | "recibiendo" | "completada" | "rechazada" | "sin-confirmar";
export type EstadoSincronizacion = Record<TipoSincronizacion, EstadoSync>;
export interface AmbitoSync {
  barberiaId: string;
  phoneNumberId: string;
  wabaId: string;
}
export interface HistorialCoex {
  id: string;
  cliente: string;
  entrante: boolean;
  texto: string;
  fecha: Date;
}
export interface ContactoCoex {
  identidad: string;
  nombre: string | null;
  eliminado: boolean;
  fecha: Date;
}

export interface MetaSincronizacion {
  solicitarDatos(phoneNumberId: string, token: string, tipo: TipoSincronizacion): Promise<string>;
}

export interface EventoCoex {
  phoneNumberId: string;
  wabaId: string;
  historial?: { estado: "recibiendo" | "completada" | "rechazada"; mensajes: HistorialCoex[] };
  contactos?: ContactoCoex[];
}

export interface RepositorioSincronizacion {
  reclamar(barberiaId: string, tipo: TipoSincronizacion, ahora: Date): Promise<AmbitoSync | null>;
  resultado(ambito: AmbitoSync, tipo: TipoSincronizacion, solicitud: string | null): Promise<void>;
  recibir(evento: EventoCoex): Promise<void>;
  rechazarHistorial(phoneNumberId: string): Promise<void>;
  retirar(barberiaId: string): Promise<void>;
}
