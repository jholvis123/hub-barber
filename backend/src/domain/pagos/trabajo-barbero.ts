/** Un servicio que el barbero atendió y se cobró. */
export interface ServicioHecho {
  cobroId: string;
  /** Hora de la cita (en un registro rápido, cuando se registró). */
  inicio: Date;
  servicio: string;
  cliente: string | null;
  /** Registro rápido: cliente sin cita, cargado como «cliente de paso». */
  rapida: boolean;
  metodo: "EFECTIVO" | "QR";
  precioCentavos: number;
  descuentoCentavos: number;
  cobradoCentavos: number;
  /** Parte que el cliente ya había pagado por QR al reservar. */
  adelantoCentavos: number;
  porcentajeComision: number;
  comisionCentavos: number;
  /** Comisión que perdió por una devolución que fue su falla. */
  comisionPerdidaCentavos: number;
}

/** Una cita suya que todavía no se atendió ni cobró. */
export interface CitaPorAtender {
  reservaId: string;
  inicio: Date;
  servicio: string;
  cliente: string | null;
  precioCentavos: number;
}

export interface ServicioAgrupado {
  servicio: string;
  cantidad: number;
  rapidas: number;
  cobradoCentavos: number;
  comisionCentavos: number;
}

export interface ResumenTrabajo {
  servicios: number;
  /** Lo que le toca por comisión (ya descontado lo que perdió por devoluciones). */
  comisionCentavos: number;
  cobradoCentavos: number;
  efectivoCentavos: number;
  /** QR al cobrar más los adelantos por QR. */
  qrCentavos: number;
  conCita: number;
  rapidas: number;
  noVinieron: number;
  porAtender: number;
  /** De más a menos ganado. */
  porServicio: ServicioAgrupado[];
}

/** Lo que entró en efectivo de un cobro: lo cobrado menos lo que ya había llegado por QR. */
export const efectivoDe = (h: ServicioHecho) => h.metodo === "EFECTIVO" ? Math.max(0, h.cobradoCentavos - h.adelantoCentavos) : 0;
export const comisionNeta = (h: ServicioHecho) => h.comisionCentavos - h.comisionPerdidaCentavos;

export function resumirTrabajo(hechos: readonly ServicioHecho[], porAtender: readonly CitaPorAtender[], noVinieron: number): ResumenTrabajo {
  const grupos = new Map<string, ServicioAgrupado>();
  let comision = 0, cobrado = 0, efectivo = 0, rapidas = 0;
  for (const h of hechos) {
    const neta = comisionNeta(h);
    comision += neta;
    cobrado += h.cobradoCentavos;
    efectivo += efectivoDe(h);
    if (h.rapida) rapidas++;
    const g = grupos.get(h.servicio) ?? { servicio: h.servicio, cantidad: 0, rapidas: 0, cobradoCentavos: 0, comisionCentavos: 0 };
    g.cantidad++;
    if (h.rapida) g.rapidas++;
    g.cobradoCentavos += h.cobradoCentavos;
    g.comisionCentavos += neta;
    grupos.set(h.servicio, g);
  }
  return {
    servicios: hechos.length,
    comisionCentavos: comision,
    cobradoCentavos: cobrado,
    efectivoCentavos: efectivo,
    qrCentavos: cobrado - efectivo,
    conCita: hechos.length - rapidas,
    rapidas,
    noVinieron,
    porAtender: porAtender.length,
    porServicio: [...grupos.values()].sort((a, b) => b.comisionCentavos - a.comisionCentavos || b.cantidad - a.cantidad || a.servicio.localeCompare(b.servicio)),
  };
}
