export interface ConfigMensajeria {
  /** Web de reservas, ej. "https://reservas.tudominio.com". */
  urlFrontend: string;
  /** Cuántas horas antes de la cita se envía el recordatorio. */
  horasRecordatorio: number;
  /** Plantillas aprobadas en Meta, para escribir fuera de la ventana de 24 h (null = no usar). */
  plantillas: {
    idioma: string;
    confirmacion: string | null;
    recordatorio: string | null;
    cancelacion: string | null;
    /** Aviso al barbero y al dueño: {{1}} qué pasó, {{2}} cliente, {{3}} servicio y barbero, {{4}} fecha y hora. */
    equipo: string | null;
  };
}
