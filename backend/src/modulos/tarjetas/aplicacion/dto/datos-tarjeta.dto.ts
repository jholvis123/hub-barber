/** Todo lo que se dibuja en la tarjeta, ya en texto. */
export interface DatosTarjetaDto {
  /** Diseño a usar: "nocturno", "editorial"... (si no existe, se usa "base"). */
  temaId: string;
  /** Color de marca de la barbería; reemplaza el acento del tema. */
  colorPrimario: string | null;
  nombreBarberia: string;
  direccion: string | null;
  nombreCliente: string | null;
  servicio: string;
  barbero: string;
  /** "martes 15 de diciembre" */
  fechaTexto: string;
  /** "10:00" */
  horaTexto: string;
  /** "Bs 65" */
  precioTexto: string;
  /** Código corto para identificar la reserva en el local, ej. "A1B2C3". */
  codigo: string;
}
