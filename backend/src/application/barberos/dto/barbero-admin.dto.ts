import type { AcuerdoPago } from "../../../domain/pagos/acuerdo-pago.js";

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
  /** false = falta definir cómo se le paga (barberos creados antes de pedirlo al agregarlos). */
  tieneAcuerdo: boolean;
  reservasProximas: number;
}

export interface DatosBarbero {
  nombre: string;
  especialidad?: string | null;
  whatsapp?: string | null;
  /** Servicios que hace. */
  servicioIds?: string[];
  /** Cómo se le paga: obligatorio al agregarlo. */
  acuerdo: AcuerdoPago;
}

export type CambiosBarbero = Partial<Omit<DatosBarbero, "servicioIds" | "acuerdo">> & { activo?: boolean };
