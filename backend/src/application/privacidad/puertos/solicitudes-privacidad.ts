import type { Actor } from "../../compartido/seguridad/actor.js";

export type TipoPrivacidad = "acceso" | "correccion" | "eliminacion";
export type EstadoPrivacidad = "pendiente" | "en_revision" | "verificada" | "resuelta" | "rechazada";
export type MetodoPrivacidad = "canal_preexistente" | "presencial";

export interface SeguimientoPrivacidad {
  estado: EstadoPrivacidad;
  mensajes: { autor: "solicitante" | "equipo"; texto: string; fecha: string }[];
}

export interface ResumenPrivacidad {
  id: string;
  referencia: string;
  tipo: TipoPrivacidad;
  estado: EstadoPrivacidad;
  version: number;
  fecha: string;
  barberia: { id: string; nombre: string } | null;
}

export interface RevisionPrivacidad {
  fecha: string;
  reservas: number;
  cobros: number;
  sellos: number;
  mensajesWhatsapp: number;
  conversacionesWhatsapp: number;
  reservasVigentes: number;
}

export interface DetallePrivacidad extends ResumenPrivacidad, SeguimientoPrivacidad {
  contacto: string;
  descripcion: string;
  verificacion: { metodo: MetodoPrivacidad; nota: string } | null;
  observaciones: { texto: string; fecha: string }[];
  revision: RevisionPrivacidad | null;
}

export interface AltaPrivacidad {
  tipo: TipoPrivacidad;
  contacto: string;
  descripcion: string;
  slug?: string;
}

export interface GestionPrivacidad {
  version: number;
  estado?: EstadoPrivacidad;
  respuesta?: string;
  observacion?: string;
  verificacion?: { metodo: MetodoPrivacidad; nota: string };
}

export interface SolicitudesPrivacidad {
  crear(datos: AltaPrivacidad, codigoHash: string): Promise<void>;
  barberias(termino: string): Promise<{ slug: string; nombre: string }[]>;
  seguimiento(codigoHash: string, mensaje?: string): Promise<SeguimientoPrivacidad>;
  listar(filtro: { estado?: EstadoPrivacidad; barberiaId?: string; desde?: string }): Promise<{
    solicitudes: ResumenPrivacidad[]; siguiente: string | null;
  }>;
  detalle(id: string): Promise<DetallePrivacidad>;
  estadoGestion(id: string): Promise<{ estado: EstadoPrivacidad; verificada: boolean; version: number }>;
  gestionar(actor: Actor, id: string, cambios: GestionPrivacidad): Promise<void>;
  preparar(actor: Actor, id: string, version: number, ahora: Date): Promise<RevisionPrivacidad>;
  consumirLimite(clave: string, ahora: Date, maximo: number): Promise<boolean>;
}

export interface CodigosPrivacidad {
  generar(): string;
  huella(codigo: string): string;
  claveLimite(ambito: string, valor: string): string;
}
