/**
 * Reubicación: un barbero avisa que no puede atender un día y tiene citas. A cada cliente se le propone otro barbero
 * libre a la misma hora (o elegir otra hora, o cancelar). El cliente decide con un botón; nada se mueve sin su «sí».
 */

/** Motivo que ve el cliente; lo elige el barbero. El motivo exacto («estoy enfermo») nunca llega al cliente. */
export const MOTIVOS_REUBICACION = ["personales", "salud", "ninguno"] as const;
export type MotivoReubicacion = typeof MOTIVOS_REUBICACION[number];

export function textoMotivo(motivo: MotivoReubicacion): string {
  return motivo === "salud" ? " por motivos de salud" : motivo === "personales" ? " por motivos personales" : "";
}

/**
 * enviada: el cliente recibió la propuesta y puede responder.
 * no_enviada: el cliente no escribió en 24 h y WhatsApp no deja escribirle sin plantilla: lo resuelve el dueño.
 * Las demás son respuestas o el vencimiento; ninguna vuelve atrás.
 */
export const ESTADOS_PROPUESTA = ["enviada", "no_enviada", "aceptada", "otra_hora", "cancelada", "sin_respuesta"] as const;
export type EstadoPropuesta = typeof ESTADOS_PROPUESTA[number];

/**
 * Se responde una propuesta enviada o una que venció sin respuesta (el dueño ya fue avisado, pero el cliente aún puede
 * decidir). Una ya respondida no cambia: un botón repetido o viejo no mueve nada.
 */
export function puedeResponderse(estado: EstadoPropuesta): boolean {
  return estado === "enviada" || estado === "sin_respuesta";
}

/** Horas antes de la cita en que, si el cliente no respondió, se le avisa al dueño para que lo llame. */
export const HORAS_AVISO_SIN_RESPUESTA = 3;

export interface CandidatoReemplazo {
  id: string;
  nombre: string;
  servicioIds: string[];
  /** Libre a la hora de la cita, según la agenda real. */
  libre: boolean;
  /** Citas que ya tiene ese día: se recomienda al que tiene menos. */
  citasDelDia: number;
}

/** Barbero recomendado: hace el servicio, está libre a esa hora y, entre ellos, el que tiene menos citas ese día. */
export function elegirReemplazo(servicioId: string, candidatos: CandidatoReemplazo[]): CandidatoReemplazo | null {
  return candidatos.filter((c) => c.libre && c.servicioIds.includes(servicioId))
    .sort((a, b) => a.citasDelDia - b.citasDelDia || a.nombre.localeCompare(b.nombre))[0] ?? null;
}

/** Botones del cliente: aceptar al recomendado, ver otras horas, elegir una hora ofrecida o cancelar. */
export type RespuestaReubicacion =
  | { tipo: "si"; propuestaId: string }
  | { tipo: "otra"; propuestaId: string }
  | { tipo: "hora"; propuestaId: string; barberoId: string; inicio: Date }
  | { tipo: "cancelar"; propuestaId: string };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export const idBotonReubicacion = {
  si: (id: string) => `rb:si:${id}`,
  otra: (id: string) => `rb:otra:${id}`,
  cancelar: (id: string) => `rb:no:${id}`,
  /** La hora va en minutos desde 1970 (UTC) para que el id sea corto. */
  hora: (id: string, barberoId: string, inicio: Date) => `rb:h:${id}:${barberoId}:${Math.round(+inicio / 60_000)}`,
};

export function leerBotonReubicacion(boton: string | null | undefined): RespuestaReubicacion | null {
  const simple = new RegExp(`^rb:(si|otra|no):(${UUID})$`).exec(boton ?? "");
  if (simple) return { tipo: simple[1] === "si" ? "si" : simple[1] === "otra" ? "otra" : "cancelar", propuestaId: simple[2]! };
  const hora = new RegExp(`^rb:h:(${UUID}):(${UUID}):(\\d{7,9})$`).exec(boton ?? "");
  return hora ? { tipo: "hora", propuestaId: hora[1]!, barberoId: hora[2]!, inicio: new Date(Number(hora[3]) * 60_000) } : null;
}

/**
 * Traspaso: el barbero que no viene elige a otro barbero para sus citas del día, y ese barbero acepta o no.
 * pendiente: esperando la respuesta del elegido. Las demás son finales.
 */
export const ESTADOS_TRASPASO = ["pendiente", "aceptado", "rechazado", "vencido"] as const;
export type EstadoTraspaso = typeof ESTADOS_TRASPASO[number];

/** Minutos que tiene el barbero elegido para responder; luego se le vuelve a preguntar al que no viene y se avisa al dueño. */
export const MINUTOS_RESPUESTA_TRASPASO = 60;

export const idBotonTraspaso = {
  si: (id: string) => `tr:si:${id}`,
  no: (id: string) => `tr:no:${id}`,
};

export function leerBotonTraspaso(boton: string | null | undefined): { acepta: boolean; traspasoId: string } | null {
  const m = new RegExp(`^tr:(si|no):(${UUID})$`).exec(boton ?? "");
  return m ? { acepta: m[1] === "si", traspasoId: m[2]! } : null;
}
