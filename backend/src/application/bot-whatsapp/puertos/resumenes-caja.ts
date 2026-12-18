/** Lo que el dueño necesita saber de una caja cerrada. */
export interface ResumenCajaAviso {
  barberia: string;
  zonaHoraria: string;
  abiertaEn: Date;
  cerradaEn: Date | null;
  cerradaPor: string | null;
  cobros: number;
  efectivo: string;
  qr: string;
  salidas: string;
  esperado: string;
  contado: string | null;
  /** contado − esperado, en centavos (null si no se contó). */
  diferenciaCentavos: number | null;
  diferencia: string | null;
}

export interface ResumenesCaja {
  resumen(barberiaId: string, cajaId: string): Promise<ResumenCajaAviso | null>;
}
