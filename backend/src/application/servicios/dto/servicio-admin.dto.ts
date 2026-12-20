import type { MediaServicioDto } from "./media-servicio.dto.js";

export interface ServicioAdminDto {
  id: string;
  nombre: string;
  descripcion: string | null;
  precioCentavos: number;
  /** "Bs 45" */
  precioTexto: string;
  duracionMin: number;
  /** % de comisión del barbero en este servicio (null = sin definir). */
  comisionPorcentaje: number | null;
  orden: number;
  activo: boolean;
  /** Cuántos barberos activos lo hacen. */
  barberosActivos: number;
  media: MediaServicioDto | null;
}

export interface DatosServicio {
  nombre: string;
  descripcion?: string | null;
  /** En bolivianos: 45 o 45.5 */
  precio: number;
  duracionMin: number;
  /** % de comisión del barbero (0–100). Obligatorio al crear si la barbería paga "por servicio". */
  comisionPorcentaje?: number | null;
  /** Al crear: asignarlo a todos los barberos activos (por defecto sí). */
  asignarATodos?: boolean;
}

export type CambiosServicio = Partial<Omit<DatosServicio, "asignarATodos">> & { activo?: boolean };
