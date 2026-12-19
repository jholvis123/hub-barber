/** Contrato para prepago bancario futuro, separado de los cobros de caja. */
export interface PasarelaQr {
  emitir(datos: { barberiaId: string; reservaId: string; montoCentavos: number; moneda: string; claveIdempotencia: string }): Promise<{
    referencia: string; contenidoQr: string; expiraEn: Date;
  }>;
  verificar(barberiaId: string, referencia: string): Promise<{
    estado: "pendiente" | "pagado" | "rechazado" | "expirado"; montoCentavos: number; moneda: string;
  }>;
}
