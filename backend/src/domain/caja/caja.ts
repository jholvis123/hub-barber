export const MOTIVOS_SALIDA = ["adelanto", "insumos", "otro"] as const;
export type MotivoSalida = (typeof MOTIVOS_SALIDA)[number];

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
