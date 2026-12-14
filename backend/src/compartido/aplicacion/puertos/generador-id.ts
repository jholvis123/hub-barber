/** Genera identificadores nuevos. Se inyecta para poder fijarlos en las pruebas. */
export interface GeneradorId {
  nuevo(): string;
}
