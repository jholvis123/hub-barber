import type { ResultadoEliminacion } from "../../compartido/dto/resultado-eliminacion.js";
import type { AcuerdoPago } from "../../../domain/pagos/acuerdo-pago.js";

/** Forma de pago con la que entra un barbero nuevo (se guarda junto con él). */
export interface AcuerdoInicial {
  acuerdo: AcuerdoPago;
  desde: Date;
  creadoPorId: string | null;
}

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
  /** false = todavía no se definió cómo se le paga. */
  tieneAcuerdo: boolean;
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
  /** Se agrega al final del orden, con su forma de pago, en una sola transacción. */
  crear(barberiaId: string, datos: FilaBarbero, servicioIds: string[], acuerdo: AcuerdoInicial): Promise<string>;
  actualizar(barberiaId: string, barberoId: string, cambios: Partial<FilaBarbero>): Promise<void>;
  /** Elimina solo fichas inactivas sin historial y devuelve las claves de sus imágenes. */
  /**
   * Sin historial se borra (con su acceso al panel); con citas, cobros, pagos o traspasos se archiva:
   * inactivo, sin acceso y fuera del panel. Devuelve las fotos que ya no se usan. null si no existe.
   */
  eliminar(barberiaId: string, barberoId: string): Promise<{ resultado: ResultadoEliminacion; claves: string[] } | null>;
  asignarServicios(barberoId: string, servicioIds: string[]): Promise<void>;
  ordenar(barberiaId: string, ids: string[]): Promise<void>;
}
