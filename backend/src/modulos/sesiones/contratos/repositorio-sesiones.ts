export interface SesionGuardada {
  id: string;
  administradorId: string;
  expiraEn: Date;
  caducaEn: Date;
  ultimoUsoEn: Date;
}

export interface NuevaSesion {
  administradorId: string;
  hashToken: string;
  expiraEn: Date;
  caducaEn: Date;
  ip: string | null;
  agente: string | null;
}

export interface RepositorioSesiones {
  crear(datos: NuevaSesion): Promise<string>;
  buscarPorHash(hashToken: string): Promise<SesionGuardada | null>;
  renovar(id: string, expiraEn: Date, usoEn: Date): Promise<void>;
  eliminar(id: string): Promise<void>;
  /** Cierra todas las sesiones de un administrador, salvo una (la actual). */
  eliminarDeAdministrador(administradorId: string, exceptoId?: string): Promise<number>;
}
