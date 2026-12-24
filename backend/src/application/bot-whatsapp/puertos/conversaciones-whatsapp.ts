export interface OpcionConversacion {
  id: string;
  texto: string;
  inicio?: string;
}

import type { AlcanceAgenda, AlcanceEquipo, HechoCatalogo, IntencionCatalogo, LecturaConversacion, PreferenciaEstiloChat, ResultadoInterpretacion } from "./interpretador-conversacion.js";
import type { ReservaDto } from "../../reservas/dto/reserva.dto.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { AccionGuion } from "../../../domain/guion-bot/guion.js";
import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";

/** Respuesta del guion general, ya armada para WhatsApp. */
export interface RespuestaGuion {
  situacion: string;
  variante: string;
  /** null: el bot calla (insultos repetidos). */
  mensaje: MensajeSaliente | null;
  accion?: AccionGuion;
  reservaId?: string;
}

export interface SeleccionConversacion {
  servicioId?: string;
  barberoId?: string;
  fecha?: string;
  horaSolicitada?: string;
  franja?: "exacta" | "desde" | "hasta";
}

export type HorarioChat = { fecha: string; hora: string; inicio: string; servicioId: string; barberoId: string };
export type ConsultaAgendaChat = {
  alcance: AlcanceAgenda;
  equipo: AlcanceEquipo;
  servicioId?: string;
  barberoId?: string;
  fecha?: string;
  hasta?: string;
  fechaEstricta?: boolean;
  hora?: string;
  franja?: SeleccionConversacion["franja"];
  opciones: HorarioChat[];
  yaMostrados?: string[];
  fechasMostradas?: string[];
};

export interface EstadoConversacion extends SeleccionConversacion {
  paso: "menu" | "servicio" | "barbero" | "fecha" | "hora" | "confirmar" | "confirmar-cita" | "cancelar" | "confirmar-cancelacion" | "lista" | "elegir-reprogramacion" | "confirmar-reprogramacion";
  intencion?: "horarios" | "reservar" | "reprogramar";
  memoria?: SeleccionConversacion;
  inicio?: string;
  cotizacion?: { precioCentavos: number; duracionMin: number; moneda: string };
  fichaServicioId?: string;
  reservaId?: string;
  inicioAnterior?: string;
  opciones?: OpcionConversacion[];
  listaDe?: "servicios" | "barberos" | "horarios";
  pagina?: number;
  historial?: { rol: "cliente" | "asistente"; evento: string }[];
  ultimoEntranteEn?: string;
  turnos?: TurnoConversacional[];
  iniciada?: boolean;
  preferenciaEstilo?: PreferenciaEstiloChat;
  entrega?: string;
  propuestaVisibleEn?: number;
  agenda?: ConsultaAgendaChat;
  aclaraciones?: number;
  viendoCitas?: boolean;
  simulacion?: { turnos: number; cita?: Pick<ReservaDto, "id" | "estado" | "fecha" | "hora" | "inicio" | "fin">; servicioId?: string; barberoId?: string };
  /** Cuándo el bot se despidió: un «gracias» u «ok» después ya no recibe respuesta. */
  despedidaEn?: string;
  /** Insultos en esta conversación: al primero se avisa, después el bot calla. */
  respeto?: number;
  intercambioCatalogo?: { pregunta: IntencionCatalogo; respuesta: HechoCatalogo; mostrados: string[]; referencia?: string; presupuestoCentavos?: number };
}

export interface TurnoConversacional {
  cliente: string;
  asistente: string;
  intencion?: LecturaConversacion["intencion"];
  en: string;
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
  /** Con abrirWeb: lo que la web abre ya elegido y el texto que acompaña al enlace. */
  web?: { servicioId?: string; barberoId?: string; cuerpo?: string; boton?: string };
  motor?: ResultadoInterpretacion["motor"];
  modelo?: string;
  fallback?: ResultadoInterpretacion["fallback"];
  evento?: LecturaConversacion["intencion"];
  ms?: number;
  redaccionIa?: boolean;
  aclaracion?: boolean;
  /** No se entendió y vale la pena preguntarle al dueño: la pregunta ya minimizada. */
  consultable?: string;
  /** La IA eligió un tema del guion: lo responde el guion con los datos reales. */
  temaGuion?: string;
  resumenVerificado?: "agenda" | "horarios" | "propuesta" | "citas";
  datoVerificado?: string;
  silenciar?: boolean;
  /** Con silenciar: el bot ya se despidió y el cliente solo volvió a agradecer. */
  despedida?: boolean;
  turnoPorEntregar?: TurnoConversacional;
  muestraPropuesta?: boolean;
  intercambioPorEntregar?: EstadoConversacion["intercambioCatalogo"];
  agendaPorEntregar?: ConsultaAgendaChat;
  /** La respuesta es el saludo o el menú: el canal puede mostrarlo como tarjeta con botones. */
  vista?: "menu";
  /** Opciones que el cliente puede tocar en lugar de escribir (botones o lista). Las arma el código, nunca la IA. */
  tocables?: OpcionTocable[];
  fichaServicio?: { id: string; nombre: string; imagenUrl: string | null };
  /** La respondió el guion general: se envía tal cual y el canal ejecuta su acción. */
  guion?: RespuestaGuion;
}

export interface OpcionTocable {
  /** Id del botón; al tocarlo vuelve como `botonId` y se comprueba contra el estado vigente. */
  id: string;
  titulo: string;
  descripcion?: string;
}

export interface ConversacionesWhatsapp {
  procesar(clave: ClaveConversacion, ahora: Date, decidir: (estado: EstadoConversacion) => Promise<RespuestaConversacion>, horas?: number): Promise<RespuestaConversacion>;
  registrarEnvio?(clave: ClaveConversacion, operacion: string, ahora: Date, datos: {
    turno?: TurnoConversacional; limite: number; muestraPropuesta: boolean; intercambio?: EstadoConversacion["intercambioCatalogo"];
    agenda?: ConsultaAgendaChat;
  }): Promise<void>;
  reiniciarHilo?(barberiaId: string, hiloId: string, actor: Actor, ahora: Date): Promise<void>;
}
