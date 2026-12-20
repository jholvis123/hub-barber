import type { ReglasBarberia } from "../barberias/reglas-barberia.js";

/** visita: cita cobrada · manual: visita sin reserva · canje: se usó el premio · vencido: se perdieron por no volver. */
export const TIPOS_MOVIMIENTO_SELLO = ["visita", "manual", "canje", "vencido"] as const;
export type TipoMovimientoSello = (typeof TIPOS_MOVIMIENTO_SELLO)[number];

/** Con "los sellos vencen", se pierden tras este tiempo sin sumar uno. */
export const DIAS_VENCIMIENTO_SELLOS = 180;
const MS_DIA = 86_400_000;

/** Lo guardado de la tarjeta de un cliente. */
export interface SaldoSellos {
  /** Suma de todos los movimientos. */
  saldo: number;
  /** Último sello sumado (visita o manual). */
  ultimoSello: Date | null;
  /** Premios ya usados. */
  canjes: number;
}

export interface EstadoTarjeta {
  sellos: number;
  meta: number;
  faltan: number;
  premioListo: boolean;
  /** Sellos guardados que ya vencieron (hay que darlos de baja antes de sumar). */
  vencidos: number;
}

export const SALDO_VACIO: SaldoSellos = { saldo: 0, ultimoSello: null, canjes: 0 };

/** Cuántos sellos valen hoy y si el premio está listo. */
export function estadoTarjeta(s: SaldoSellos, fidelidad: ReglasBarberia["fidelidad"], ahora: Date): EstadoTarjeta {
  const vencio =
    fidelidad.sellosVencen && s.saldo > 0 && s.ultimoSello !== null && ahora.getTime() - s.ultimoSello.getTime() > DIAS_VENCIMIENTO_SELLOS * MS_DIA;
  const sellos = vencio ? 0 : Math.max(s.saldo, 0);
  const meta = fidelidad.sellosMeta;
  return { sellos, meta, faltan: Math.max(meta - sellos, 0), premioListo: sellos >= meta, vencidos: vencio ? s.saldo : 0 };
}
