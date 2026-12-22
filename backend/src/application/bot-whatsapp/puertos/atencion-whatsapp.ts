export interface ClaveAtencion {
  barberiaId: string;
  phoneNumberId: string;
  destinatario: string;
}

export type MinutosPausa = 15 | 30 | 60;

export interface HiloWhatsapp extends ClaveAtencion {
  id: string;
  revision: number;
  humana: boolean;
  solicitada: boolean;
  pausaHasta: Date | null;
  /** Última decisión del equipo (pedir, tomar, responder): desde ahí corre el vencimiento de la atención humana. */
  decisionEn?: Date | null;
  /** Cuándo se le dijo al cliente que sigue en espera de una persona (una vez por espera). */
  avisoEsperaEn?: Date | null;
  actividadEn: Date;
  nombre?: string | null;
}

export interface EventoHumano {
  id: string;
  phoneNumberId: string;
  cuenta: string;
  cliente: string;
  bsuid?: string;
  fecha: Date;
  texto: string | null;
  tipo: string;
}

export interface EventoEntrega {
  id: string;
  phoneNumberId: string;
  cuenta: string;
  estado: "sent" | "delivered" | "read" | "failed";
  codigo: number | null;
}

export interface BandejaWhatsappRepo {
  identificar(clave: ClaveAtencion, bsuid?: string): Promise<string>;
  tocar(clave: ClaveAtencion, ahora: Date): Promise<HiloWhatsapp>;
  eco(clave: ClaveAtencion, evento: EventoHumano, pausa: 15 | 30 | 60 | null | undefined): Promise<void>;
  entrega(clave: Omit<ClaveAtencion, "destinatario">, evento: EventoEntrega): Promise<void>;
  conHilo<T>(clave: ClaveAtencion, ejecutar: (hilo: HiloWhatsapp) => Promise<T>): Promise<T | undefined>;
  decidir(clave: ClaveAtencion, accion: "pedir" | "pausar" | "reanudar", ahora: Date, minutos?: MinutosPausa): Promise<void>;
  /** Anota que se le avisó al cliente que sigue en espera; false si ya se le avisó en esta espera. */
  anotarEspera(clave: ClaveAtencion, ahora: Date): Promise<boolean>;
  /** Marca la conversación como «pidió atención» sin pausar al bot. */
  avisar(clave: ClaveAtencion, ahora: Date): Promise<void>;
  porId(ambito: Omit<ClaveAtencion, "destinatario">, id: string): Promise<HiloWhatsapp | null>;
  listar(ambito: Omit<ClaveAtencion, "destinatario">, despues?: string): Promise<{ hilos: HiloWhatsapp[]; siguiente: string | null }>;
  pendientes(ambito: Omit<ClaveAtencion, "destinatario">): Promise<number>;
  historial(clave: ClaveAtencion, antes?: string): Promise<{
    mensajes: { id: string; origen: string; texto: string; fecha: Date; estado: string | null; codigo: number | null }[];
    anterior: string | null;
  }>;
  enviarManual(clave: ClaveAtencion, operacion: string, texto: string,
    enviar: () => Promise<{ waMessageId: string | null }>): Promise<void>;
}
