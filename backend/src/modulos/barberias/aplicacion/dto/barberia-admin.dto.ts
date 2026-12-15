import type { Marca, Tema } from "../../dominio/objetos-valor/configuracion-barberia.js";

export interface BarberiaAdminDto {
  id: string;
  slug: string;
  nombre: string;
  direccion: string | null;
  zonaHoraria: string;
  moneda: string;
  temaId: string;
  marca: Marca;
  pedirServicio: boolean;
  whatsappPhoneNumberId: string | null;
  whatsappNumero: string | null;
  /** Recibe por WhatsApp los avisos de citas. */
  whatsappDueno: string | null;
  activa: boolean;
  /** Enlace público de reserva, para copiar y compartir. */
  urlReserva: string;
  creadoEn: string;
  totales: { barberosActivos: number; serviciosActivos: number; reservasProximas: number };
}

export interface DatosBarberia {
  slug: string;
  nombre: string;
  direccion?: string | null;
  zonaHoraria?: string;
  temaId?: Tema | string;
  marca?: Marca;
  pedirServicio?: boolean;
  whatsappPhoneNumberId?: string | null;
  whatsappNumero?: string | null;
  whatsappDueno?: string | null;
}

export type CambiosBarberia = Partial<DatosBarberia> & { activa?: boolean };
