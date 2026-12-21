export interface OpcionConversacion {
  id: string;
  texto: string;
}

import type { LecturaConversacion, ResultadoInterpretacion } from "./interpretador-conversacion.js";
import type { ReservaDto } from "../../reservas/dto/reserva.dto.js";

export interface SeleccionConversacion {
  servicioId?: string;
  barberoId?: string;
  fecha?: string;
  horaSolicitada?: string;
  franja?: "exacta" | "desde" | "hasta";
}

export interface EstadoConversacion extends SeleccionConversacion {
  paso: "menu" | "servicio" | "barbero" | "fecha" | "hora" | "confirmar" | "confirmar-cita" | "cancelar" | "confirmar-cancelacion" | "lista" | "elegir-reprogramacion" | "confirmar-reprogramacion";
  intencion?: "horarios" | "reservar" | "reprogramar";
  memoria?: SeleccionConversacion;
  inicio?: string;
  reservaId?: string;
  inicioAnterior?: string;
  opciones?: OpcionConversacion[];
  listaDe?: "servicios" | "barberos" | "horarios";
  pagina?: number;
  historial?: { rol: "cliente" | "asistente"; evento: string }[];
  ultimoEntranteEn?: string;
  simulacion?: { turnos: number; cita?: Pick<ReservaDto, "id" | "estado" | "fecha" | "hora" | "inicio" | "fin"> };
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
  motor?: ResultadoInterpretacion["motor"];
  fallback?: ResultadoInterpretacion["fallback"];
  evento?: LecturaConversacion["intencion"];
  ms?: number;
}

export interface ConversacionesWhatsapp {
  procesar(clave: ClaveConversacion, ahora: Date, decidir: (estado: EstadoConversacion) => Promise<RespuestaConversacion>): Promise<RespuestaConversacion>;
}
