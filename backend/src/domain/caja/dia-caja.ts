import type { MetodoCobro } from "../pagos/comision.js";

/** Un cobro hecho hoy (de una cita de hoy o de días anteriores). */
export interface CobroDelDia {
  reservaId: string;
  barbero: { id: string; nombre: string };
  metodo: MetodoCobro;
  cobradoCentavos: number;
  /** Parte que ya había llegado por QR como adelanto. */
  adelantoCentavos: number;
  comisionCentavos: number;
  /** null: se cobró sin caja abierta. */
  cajaId: string | null;
}

export type EstadoCitaDia = "PENDIENTE" | "CONFIRMADA" | "COMPLETADA" | "NO_ASISTIO";

/** Una cita de la agenda de hoy (sin las canceladas). */
export interface CitaDelDia {
  reservaId: string;
  inicio: Date;
  estado: EstadoCitaDia;
  precioCentavos: number;
  cliente: string | null;
  /** Registro rápido: cliente sin cita. */
  dePaso: boolean;
  servicio: string;
  barbero: { id: string; nombre: string };
  /** Adelanto aprobado por QR (0 si no hubo). */
  adelantoCentavos: number;
  /** Lo cobrado (null si todavía no se cobró). */
  cobradoCentavos: number | null;
}

/** Cómo está cada cita para la caja. */
export type SituacionCita = "cobrada" | "rapida" | "por-cobrar" | "por-atender" | "no-vino";

export function situacionCita(c: CitaDelDia): SituacionCita {
  if (c.estado === "NO_ASISTIO") return "no-vino";
  if (c.cobradoCentavos !== null) return c.dePaso ? "rapida" : "cobrada";
  return c.estado === "COMPLETADA" ? "por-cobrar" : "por-atender";
}

/** Lo que todavía no se cobró de una cita: su precio menos el adelanto que ya llegó. */
export function faltaDeCita(c: CitaDelDia): number {
  const s = situacionCita(c);
  return s === "por-cobrar" || s === "por-atender" ? Math.max(0, c.precioCentavos - c.adelantoCentavos) : 0;
}

export interface BarberoDelDia {
  barbero: { id: string; nombre: string };
  /** Servicios cobrados hoy. */
  atendidos: number;
  /** Citas de hoy que faltan atender o cobrar. */
  pendientes: number;
  cobradoCentavos: number;
  comisionCentavos: number;
}

export interface ResumenDia {
  servicios: number;
  cobradoCentavos: number;
  /** Lo que entró en efectivo (sin la parte que ya era adelanto). */
  efectivoCentavos: number;
  /** Lo que entró por QR, incluidos los adelantos usados en los cobros de hoy. */
  qrCentavos: number;
  /** Adelantos por QR aprobados hoy (de citas de hoy o futuras). */
  adelantosRecibidosCentavos: number;
  faltaCobrarCentavos: number;
  /** Cobros de hoy hechos sin caja abierta. */
  sinCaja: { cobros: number; centavos: number };
  porBarbero: BarberoDelDia[];
}

/** Suma el día para la caja: lo cobrado, lo que falta y el detalle por barbero. */
export function resumirDia(cobros: CobroDelDia[], citas: CitaDelDia[], adelantosRecibidosCentavos: number): ResumenDia {
  const suma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const barberos = new Map<string, BarberoDelDia>();
  const de = (b: { id: string; nombre: string }) => {
    let fila = barberos.get(b.id);
    if (!fila) barberos.set(b.id, fila = { barbero: b, atendidos: 0, pendientes: 0, cobradoCentavos: 0, comisionCentavos: 0 });
    return fila;
  };
  for (const c of cobros) {
    const fila = de(c.barbero);
    fila.atendidos += 1;
    fila.cobradoCentavos += c.cobradoCentavos;
    fila.comisionCentavos += c.comisionCentavos;
  }
  for (const c of citas) {
    const s = situacionCita(c);
    if (s === "por-cobrar" || s === "por-atender") de(c.barbero).pendientes += 1;
  }
  const sinCaja = cobros.filter((c) => c.cajaId === null);
  return {
    servicios: cobros.length,
    cobradoCentavos: suma(cobros.map((c) => c.cobradoCentavos)),
    efectivoCentavos: suma(cobros.filter((c) => c.metodo === "EFECTIVO").map((c) => c.cobradoCentavos - c.adelantoCentavos)),
    qrCentavos: suma(cobros.map((c) => c.metodo === "QR" ? c.cobradoCentavos : c.adelantoCentavos)),
    adelantosRecibidosCentavos,
    faltaCobrarCentavos: suma(citas.map(faltaDeCita)),
    sinCaja: { cobros: sinCaja.length, centavos: suma(sinCaja.map((c) => c.cobradoCentavos)) },
    porBarbero: [...barberos.values()].sort((a, b) => b.cobradoCentavos - a.cobradoCentavos || a.barbero.nombre.localeCompare(b.barbero.nombre)),
  };
}
