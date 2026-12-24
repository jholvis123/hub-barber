import type { BarberiaMensajeria } from "./directorio-barberias.js";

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
    /** Plantilla del aviso al equipo. */
    equipo: string | null;
    /** Plantilla del resumen de caja al dueño. */
    cierreCaja: string | null;
    /** Plantilla del aviso de sello sumado al cliente. */
    sellos: string | null;
    /** Plantilla de Marketing del recordatorio mensual de redes (imagen y botones). */
    redes?: string | null;
  };
}

export function plantillasDe(barberia: BarberiaMensajeria, config: ConfigMensajeria) {
  return barberia.plantillasPropias && barberia.ajustesWhatsapp ? barberia.ajustesWhatsapp.plantillas : config.plantillas;
}
