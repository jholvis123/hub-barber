export const TIPOS_PRIVACIDAD = ["acceso", "correccion", "eliminacion"] as const;
export const ESTADOS_PRIVACIDAD = ["pendiente", "en_revision", "verificada", "resuelta", "rechazada"] as const;
export const METODOS_PRIVACIDAD = ["canal_preexistente", "presencial"] as const;
export type TipoPrivacidad = typeof TIPOS_PRIVACIDAD[number];
export type EstadoPrivacidad = typeof ESTADOS_PRIVACIDAD[number];
export type MetodoPrivacidad = typeof METODOS_PRIVACIDAD[number];

export interface MensajePrivacidad {
  autor: "solicitante" | "equipo";
  texto: string;
  fecha: string;
}

export interface SeguimientoPrivacidad {
  estado: EstadoPrivacidad;
  mensajes: MensajePrivacidad[];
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
