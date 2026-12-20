import type { MediaGuardada } from "../../../domain/servicios/media-servicio.js";

export interface ServicioAdminLeido {
  id: string;
  nombre: string;
  descripcion: string | null;
  precioCentavos: number;
  duracionMin: number;
  /** % de comisión del barbero (null = sin definir). */
  comisionPorcentaje: number | null;
  orden: number;
  activo: boolean;
  barberosActivos: number;
  media: MediaGuardada | null;
}

export interface FilaServicio {
  nombre: string;
  descripcion: string | null;
  precioCentavos: number;
  duracionMin: number;
  comisionPorcentaje: number | null;
  activo: boolean;
}

export interface RepositorioServiciosAdmin {
  /** null si la barbería no existe. */
  datosBarberia(barberiaId: string): Promise<{ moneda: string } | null>;
  listar(barberiaId: string): Promise<ServicioAdminLeido[]>;
  obtener(barberiaId: string, servicioId: string): Promise<ServicioAdminLeido | null>;
  /** Se agrega al final del orden. */
  crear(barberiaId: string, datos: FilaServicio, asignarATodos: boolean): Promise<string>;
  actualizar(barberiaId: string, servicioId: string, cambios: Partial<FilaServicio>): Promise<void>;
  ordenar(barberiaId: string, ids: string[]): Promise<void>;
}
