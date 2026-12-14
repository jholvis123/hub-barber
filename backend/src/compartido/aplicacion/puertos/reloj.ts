/** Fuente de la hora actual. Se inyecta para poder fijar la hora en las pruebas. */
export interface Reloj {
  ahora(): Date;
}
