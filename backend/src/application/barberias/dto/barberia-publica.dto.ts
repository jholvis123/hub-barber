import type { EstiloBarberos } from "../../../domain/barberos/estilo-barberos.js";
import type { MediaServicioDto } from "../../servicios/dto/media-servicio.dto.js";
import type { EstiloServicios } from "../../../domain/servicios/media-servicio.js";
import type { Ubicacion } from "../../../domain/barberias/ubicacion.js";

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
  /** Fotos de sus trabajos, en orden (portafolio). */
  trabajos: TrabajoPublicoDto[];
}

/** Foto de un trabajo hecho. */
export interface TrabajoPublicoDto {
  id: string;
  url: string;
  titulo: string | null;
}

export interface BarberiaPublicaDto {
  id: string;
  slug: string;
  nombre: string;
  direccion: string | null;
  /** Cómo reconocer el lugar al llegar ("frente a la plaza"). */
  referencias: string | null;
  /** Punto en el mapa para "Cómo llegar"; null si la barbería no lo marcó. */
  ubicacion: Ubicacion | null;
  /** Foto de la entrada, para reconocer el local al llegar. */
  fotoEntradaUrl: string | null;
  whatsappNumero: string | null;
  zonaHoraria: string;
  moneda: string;
  tema: { id: string; marca: Record<string, unknown> };
  pasosReserva: string[];
  /** Redes de la barbería con su enlace, en el orden de la tarjeta «Síguenos». */
  redes: { red: "instagram" | "tiktok" | "facebook"; nombre: string; url: string }[];
  /** Cómo se muestra la foto o el video de cada servicio. */
  estiloServicios: EstiloServicios;
  estiloBarberos: EstiloBarberos;
  barberos: BarberoPublicoDto[];
  servicios: ServicioPublicoDto[];
}
