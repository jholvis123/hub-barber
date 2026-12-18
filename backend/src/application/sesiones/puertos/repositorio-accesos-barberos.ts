export interface AccesoBarbero {
  id: string;
  correo: string;
  activo: boolean;
}

export interface PerfilAccesoBarbero {
  nombre: string;
  acceso: AccesoBarbero | null;
}

export interface RepositorioAccesosBarberos {
  buscarPerfilBarbero(barberiaId: string, barberoId: string): Promise<PerfilAccesoBarbero | null>;
  cambiarAccesoBarbero(id: string, cambios: { activo?: boolean; hashContrasena?: string }): Promise<AccesoBarbero>;
}
