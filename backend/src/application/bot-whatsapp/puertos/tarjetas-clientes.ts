/** Lo que el cliente necesita saber de su tarjeta de sellos. */
export interface TarjetaClienteAviso {
  nombre: string | null;
  /** E.164 */
  telefono: string;
  sellos: number;
  meta: number;
  faltan: number;
  premio: string;
  premioListo: boolean;
}

export interface TarjetasClientes {
  /** null si el cliente no existe o la barbería apagó la tarjeta. */
  tarjeta(barberiaId: string, clienteId: string): Promise<TarjetaClienteAviso | null>;
}
