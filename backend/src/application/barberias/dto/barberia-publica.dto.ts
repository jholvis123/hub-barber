import type { EstiloBarberos } from "../../../domain/barberos/estilo-barberos.js";
import type { MediaServicioDto } from "../../servicios/dto/media-servicio.dto.js";
import type { EstiloServicios } from "../../../domain/servicios/media-servicio.js";

export interface ServicioPublicoDto {
  id: string;
  nombre: string;
  descripcion: string | null;
  precioCentavos: number;
  /** Listo para mostrar: "Bs 45". */
  precioTexto: string;
  duracionMin: number;
  media: MediaServicioDto | null;
}

export interface BarberoPublicoDto {
  id: string;
  nombre: string;
  especialidad: string | null;
  /** Retrato de medio cuerpo, fondo transparente. */
  fotoUrl: string | null;
  /** Cuerpo entero, fondo transparente. */
  fotoCuerpoUrl: string | null;
  servicioIds: string[];
}

export interface BarberiaPublicaDto {
  id: string;
  slug: string;
  nombre: string;
  direccion: string | null;
  whatsappNumero: string | null;
  zonaHoraria: string;
  moneda: string;
  tema: { id: string; marca: Record<string, unknown> };
  pasosReserva: string[];
  /** Cómo se muestra la foto o el video de cada servicio. */
  estiloServicios: EstiloServicios;
  estiloBarberos: EstiloBarberos;
  barberos: BarberoPublicoDto[];
  servicios: ServicioPublicoDto[];
}
