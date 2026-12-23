/** Lo que el bot necesita de la agenda para hablar con el equipo (resumen del día, ¿llegó?, bloqueos). */
export interface CitaEquipo {
  id: string;
  inicio: Date;
  fin: Date;
  cliente: string | null;
  telefono: string;
  servicio: string;
  servicioId: string;
}

export interface BarberoEquipo {
  id: string;
  nombre: string;
  /** E.164 */
  telefono: string;
}

/** Barbero activo con los servicios que hace (para recomendar a otro cuando uno falta). */
export interface BarberoActivo {
  id: string;
  nombre: string;
  telefono: string | null;
  servicioIds: string[];
}

export interface AgendaEquipo {
  /** Todos los barberos activos de la barbería, tengan o no WhatsApp. */
  barberosActivos(barberiaId: string): Promise<BarberoActivo[]>;
  /** Barberías activas con WhatsApp conectado. */
  barberiasConWhatsapp(): Promise<string[]>;
  barberosConWhatsapp(barberiaId: string): Promise<BarberoEquipo[]>;
  barberoPorTelefono(barberiaId: string, telefono: string): Promise<BarberoEquipo | null>;
  /** Citas pendientes o confirmadas del barbero en el rango. */
  citas(barberiaId: string, barberoId: string, desde: Date, hasta: Date): Promise<CitaEquipo[]>;
}

/** El barbero responde desde WhatsApp. */
export interface AccionesAgendaEquipo {
  llego(barberiaId: string, reservaId: string): Promise<void>;
  noAsistio(barberiaId: string, reservaId: string): Promise<void>;
  bloquear(barberiaId: string, barberoId: string, inicio: Date, fin: Date): Promise<void>;
}
