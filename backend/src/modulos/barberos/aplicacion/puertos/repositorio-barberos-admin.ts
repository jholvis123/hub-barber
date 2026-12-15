export interface BarberoAdminLeido {
  id: string;
  nombre: string;
  especialidad: string | null;
  whatsapp: string | null;
  activo: boolean;
  orden: number;
  /** Claves del almacén de archivos. */
  fotoRetrato: string | null;
  fotoCuerpo: string | null;
  servicioIds: string[];
  tieneHorario: boolean;
  reservasProximas: number;
}

export interface FilaBarbero {
  nombre: string;
  especialidad: string | null;
  whatsapp: string | null;
  activo: boolean;
}

export interface RepositorioBarberosAdmin {
  barberiaExiste(barberiaId: string): Promise<boolean>;
  /** Ids de los servicios de la barbería; `soloActivos` para el valor por defecto al crear. */
  idsServicios(barberiaId: string, soloActivos: boolean): Promise<string[]>;
  listar(barberiaId: string, desde: Date): Promise<BarberoAdminLeido[]>;
  obtener(barberiaId: string, barberoId: string, desde: Date): Promise<BarberoAdminLeido | null>;
  /** Se agrega al final del orden. */
  crear(barberiaId: string, datos: FilaBarbero, servicioIds: string[]): Promise<string>;
  actualizar(barberiaId: string, barberoId: string, cambios: Partial<FilaBarbero>): Promise<void>;
  asignarServicios(barberoId: string, servicioIds: string[]): Promise<void>;
  ordenar(barberiaId: string, ids: string[]): Promise<void>;
}
