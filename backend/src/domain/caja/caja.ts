export const MOTIVOS_SALIDA = ["adelanto", "insumos", "otro", "devolucion"] as const;
export type MotivoSalida = (typeof MOTIVOS_SALIDA)[number];
/** Las que se registran a mano; "devolucion" la crea la devolución de un cobro en efectivo. */
export const MOTIVOS_SALIDA_MANUAL = ["adelanto", "insumos", "otro"] as const satisfies readonly MotivoSalida[];
export type MotivoSalidaManual = (typeof MOTIVOS_SALIDA_MANUAL)[number];

export interface MovimientosCaja {
  inicialCentavos: number;
  /** Cobros en efectivo de esta caja. */
  efectivoCentavos: number;
  salidasCentavos: number;
}

/** Efectivo que debería haber en la caja ahora. */
export function efectivoEsperado(m: MovimientosCaja): number {
  return m.inicialCentavos + m.efectivoCentavos - m.salidasCentavos;
}

/** Diferencia al contar: negativa si falta, positiva si sobra. */
export function diferenciaAlContar(esperadoCentavos: number, contadoCentavos: number): number {
  return contadoCentavos - esperadoCentavos;
}
