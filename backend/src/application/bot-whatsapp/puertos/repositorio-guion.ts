import type { ContenidoGuion } from "../../../domain/guion-bot/guion.js";

export interface VersionGuion {
  version: number;
  contenido: ContenidoGuion;
  nota: string | null;
  autorId: string | null;
  publicadaEn: Date | null;
  actualizadoEn: Date;
}

/** Versiones del guion general: un borrador a la vez y un historial de publicadas. */
export interface RepositorioGuion {
  publicada(): Promise<VersionGuion | null>;
  borrador(): Promise<VersionGuion | null>;
  /** Crea el borrador si no hay uno, o lo reemplaza. */
  guardarBorrador(contenido: ContenidoGuion, autorId: string | null): Promise<VersionGuion>;
  /** Publica el borrador. Lanza si no hay borrador. */
  publicar(nota: string | null, autorId: string | null, ahora: Date): Promise<VersionGuion>;
  descartarBorrador(): Promise<void>;
  historial(limite: number): Promise<VersionGuion[]>;
  version(numero: number): Promise<VersionGuion | null>;
}

export interface FichaGuardada {
  barberiaId: string;
  nombre: string;
  direccion: string | null;
  referencias: string | null;
  ubicacion: boolean;
  ficha: unknown;
}

export interface RepositorioFichas {
  leer(barberiaId: string): Promise<FichaGuardada | null>;
  guardar(barberiaId: string, ficha: unknown): Promise<void>;
  /** Barberías y qué dato obligatorio les falta, para el aviso del superadmin. */
  todas(): Promise<FichaGuardada[]>;
}

export interface GrupoNoEntendido {
  normalizado: string;
  ejemplo: string;
  cantidad: number;
  barberias: number;
  ultimo: Date;
}

export interface RepositorioNoEntendidas {
  grupos(limite: number): Promise<GrupoNoEntendido[]>;
  marcar(normalizado: string, estado: "asignada" | "ignorada", situacionId: string | null): Promise<number>;
}
