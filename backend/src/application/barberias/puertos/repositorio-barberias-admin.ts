import type { ResultadoEliminacion } from "../../compartido/dto/resultado-eliminacion.js";
import type { EstiloBarberos } from "../../../domain/barberos/estilo-barberos.js";
import type { EstiloServicios } from "../../../domain/servicios/media-servicio.js";
import type { Marca } from "../../../domain/barberias/configuracion-barberia.js";
import type { Ubicacion } from "../../../domain/barberias/ubicacion.js";

export interface BarberiaAdminLeida {
  id: string;
  slug: string;
  nombre: string;
  direccion: string | null;
  referencias: string | null;
  ubicacion: Ubicacion | null;
  /** Clave en el almacén, no URL. */
  fotoEntrada: string | null;
  zonaHoraria: string;
  moneda: string;
  temaId: string;
  marca: Marca;
  pasosReserva: string[];
  estiloServicios: EstiloServicios;
  estiloBarberos: EstiloBarberos;
  whatsappPhoneNumberId: string | null;
  whatsappNumero: string | null;
  whatsappDueno: string | null;
  activa: boolean;
  creadoEn: Date;
  totales: { barberosActivos: number; serviciosActivos: number; reservasProximas: number };
}

/** Datos ya validados, listos para guardar. */
export interface FilaBarberia {
  slug: string;
  nombre: string;
  direccion: string | null;
  referencias: string | null;
  latitud: number | null;
  longitud: number | null;
  zonaHoraria: string;
  temaId: string;
  marca: Marca;
  pasosReserva: string[];
  estiloServicios: EstiloServicios;
  estiloBarberos: EstiloBarberos;
  whatsappPhoneNumberId: string | null;
  whatsappNumero: string | null;
  whatsappDueno: string | null;
  activa: boolean;
}

export interface RepositorioBarberiasAdmin {
  listar(desde: Date): Promise<BarberiaAdminLeida[]>;
  /** desde: a partir de cuándo contar reservas "próximas". */
  obtener(id: string, desde: Date): Promise<BarberiaAdminLeida | null>;
  slugEnUso(slug: string, exceptoId?: string): Promise<boolean>;
  numeroWhatsappEnUso(phoneNumberId: string, exceptoId?: string): Promise<boolean>;
  crear(datos: FilaBarberia): Promise<string>;
  actualizar(id: string, cambios: Partial<FilaBarberia>): Promise<void>;
  /** undefined si la barbería no existe; null si no tiene foto. */
  /**
   * Sin citas, cobros, caja ni pagos se borra con todo lo suyo. Con historial se archiva: inactiva, fuera del panel,
   * sin WhatsApp, con el enlace libre y sin acceso para su equipo. Devuelve las fotos que ya no se usan. null si no existe.
   */
  eliminar(id: string): Promise<{ resultado: ResultadoEliminacion; claves: string[] } | null>;
  fotoEntrada(id: string): Promise<string | null | undefined>;
  guardarFotoEntrada(id: string, clave: string | null): Promise<void>;
}
