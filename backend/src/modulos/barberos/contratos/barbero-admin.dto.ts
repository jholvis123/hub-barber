export interface BarberoAdminDto {
  id: string;
  nombre: string;
  especialidad: string | null;
  /** Recibe por WhatsApp los avisos de sus citas. */
  whatsapp: string | null;
  activo: boolean;
  orden: number;
  fotoUrl: string | null;
  fotoCuerpoUrl: string | null;
  servicioIds: string[];
  /** false = no aparece en la web hasta que se le cargue horario. */
  tieneHorario: boolean;
  reservasProximas: number;
}

export interface DatosBarbero {
  nombre: string;
  especialidad?: string | null;
  whatsapp?: string | null;
  /** Servicios que hace. Si no se indica: todos los activos de la barbería. */
  servicioIds?: string[];
}

export type CambiosBarbero = Partial<Omit<DatosBarbero, "servicioIds">> & { activo?: boolean };
