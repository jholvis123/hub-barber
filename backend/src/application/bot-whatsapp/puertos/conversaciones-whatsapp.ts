export interface OpcionConversacion {
  id: string;
  texto: string;
}

export interface EstadoConversacion {
  paso: "menu" | "servicio" | "barbero" | "fecha" | "hora" | "confirmar" | "confirmar-cita" | "cancelar" | "confirmar-cancelacion" | "lista";
  intencion?: "horarios" | "reservar";
  servicioId?: string;
  barberoId?: string;
  fecha?: string;
  inicio?: string;
  reservaId?: string;
  opciones?: OpcionConversacion[];
  pagina?: number;
}

export interface ClaveConversacion {
  barberiaId: string;
  canal: string;
  interlocutor: string;
}

export interface RespuestaConversacion {
  estado: EstadoConversacion;
  texto: string;
  abrirWeb?: boolean;
}

export interface ConversacionesWhatsapp {
  procesar(clave: ClaveConversacion, ahora: Date, decidir: (estado: EstadoConversacion) => Promise<RespuestaConversacion>): Promise<RespuestaConversacion>;
}
