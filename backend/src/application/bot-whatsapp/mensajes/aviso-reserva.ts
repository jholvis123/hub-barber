/** Lo que se cuenta de una reserva en los mensajes, ya en texto listo para leer. */
export interface AvisoReserva {
  reservaId: string;
  nombreCliente: string | null;
  nombreBarberia: string;
  direccion: string | null;
  servicio: string;
  barbero: string;
  /** "martes 15 de diciembre" */
  fechaTexto: string;
  /** "10:00" */
  horaTexto: string;
  /** "Bs 65" */
  precioTexto: string;
  duracionMin?: number;
}

/** "martes 15 de diciembre" en la zona horaria de la barbería. */
export function fechaParaMensaje(instante: Date, zonaHoraria: string): string {
  return new Intl.DateTimeFormat("es-BO", { timeZone: zonaHoraria, weekday: "long", day: "numeric", month: "long" })
    .format(instante)
    .replace(",", "");
}
