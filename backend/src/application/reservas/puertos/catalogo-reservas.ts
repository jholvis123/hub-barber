/** Datos del servicio y la barbería necesarios para crear una reserva. */
export interface ServicioReservable {
  precioCentavos: number;
  duracionMin: number;
  moneda: string;
  zonaHoraria: string;
}

export interface CatalogoReservas {
  /** null si el servicio no existe, está inactivo o es de otra barbería. */
  obtenerServicio(barberiaId: string, servicioId: string): Promise<ServicioReservable | null>;
}
