import type { EstiloBarberos } from "../../barberos/reglas/estilo-barberos.js";
import type { EstiloServicios } from "../../servicios/reglas/media-servicio.js";
import type { Marca, Tema } from "../reglas/configuracion-barberia.js";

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
  /** Cómo ve el cliente la foto o el video de cada servicio. */
  estiloServicios: EstiloServicios;
  estiloBarberos: EstiloBarberos;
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
  estiloServicios?: EstiloServicios;
  estiloBarberos?: EstiloBarberos;
  whatsappPhoneNumberId?: string | null;
  whatsappNumero?: string | null;
  whatsappDueno?: string | null;
}

export type CambiosBarberia = Partial<DatosBarberia> & { activa?: boolean };
