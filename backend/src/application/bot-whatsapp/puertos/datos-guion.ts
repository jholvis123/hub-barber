import type { FichaBot } from "../../../domain/guion-bot/ficha-bot.js";
import type { ContenidoGuion } from "../../../domain/guion-bot/guion.js";
import type { TarjetaClienteAviso } from "./tarjetas-clientes.js";

/** Lo que el guion necesita de una barbería además del catálogo público. */
export interface ContextoGuionBarberia {
  ficha: FichaBot;
  /** Clave de la foto de la entrada. */
  fotoLocal: string | null;
  /** Claves de fotos de servicios, para «fotos de trabajos». */
  fotosTrabajos: string[];
  /** Clave del retrato de cada barbero. */
  fotosBarbero: Record<string, string>;
  /** Barberos activos. */
  barberos: number;
  /** La barbería usa la tarjeta de sellos. */
  sellos: boolean;
}

export interface VisitaCliente {
  servicioId: string;
  servicio: string;
  barberoId: string;
  barbero: string;
  en: Date;
}

/** Datos del guion general del bot (versionado por el superadmin) y lo que consulta para responder. */
export interface DatosGuion {
  /** Guion publicado vigente (puede estar en caché unos segundos). */
  publicado(): Promise<ContenidoGuion>;
  contexto(barberiaId: string): Promise<ContextoGuionBarberia>;
  /** Última cita completada del cliente. */
  ultimaVisita(barberiaId: string, telefono: string): Promise<VisitaCliente | null>;
  sellos(barberiaId: string, telefono: string): Promise<TarjetaClienteAviso | null>;
  /** Mensaje que el bot no supo responder (ya minimizado). */
  noEntendida(barberiaId: string, texto: string, normalizado: string): Promise<void>;
  guardarFotoReferencia(barberiaId: string, reservaId: string, clave: string): Promise<void>;
}
