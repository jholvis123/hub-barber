import type { ModalidadPago } from "../barberias/reglas-barberia.js";

/** Un acuerdo y el tramo del periodo en que rigió. */
export interface TramoAcuerdo {
  modalidad: ModalidadPago;
  sueldoCentavos: number;
  porcentaje: number;
  desde: Date;
}

export interface ComisionCobrada {
  modalidad: string | null;
  porcentajeComision: number;
  comisionCentavos: number;
}

export interface DevolucionConCulpa {
  comisionPerdidaCentavos: number;
  /** Ej. "Corte de Raúl · 14/12". */
  nota: string;
}

export interface DatosLiquidacion {
  /** Inicio y fin (excluido) del periodo. */
  desde: Date;
  hasta: Date;
  /** Días del periodo (para el descuento por falta). */
  dias: number;
  /** Acuerdos que rigieron en el periodo, del más antiguo al más nuevo (el primero puede ser anterior a `desde`). */
  tramos: TramoAcuerdo[];
  cobros: ComisionCobrada[];
  /** Solo las devoluciones que fueron falla del barbero. */
  devoluciones: DevolucionConCulpa[];
  adelantosCentavos: number[];
  faltas: number;
  /** Lo que quedó debiendo del periodo anterior (≤ 0). */
  saldoAnteriorCentavos: number;
  reglas: { sueldoProporcional: boolean; descontarFaltas: boolean };
  /** Desde cuándo está desactivado o archivado (null si está activo). */
  bajaEn?: Date | null;
}

export type TipoLinea = "sueldo" | "faltas" | "comisiones" | "servicios" | "devolucion" | "adelantos" | "saldo";

export interface LineaLiquidacion {
  tipo: TipoLinea;
  concepto: string;
  nota: string;
  /** Con signo: lo que suma es positivo, lo que resta negativo. */
  montoCentavos: number;
}

export interface CalculoLiquidacion {
  servicios: number;
  sueldoCentavos: number;
  faltasCentavos: number;
  comisionesCentavos: number;
  devolucionesCentavos: number;
  adelantosCentavos: number;
  saldoAnteriorCentavos: number;
  /** Puede ser negativo: lo que quede debiendo pasa al periodo siguiente. */
  totalCentavos: number;
  lineas: LineaLiquidacion[];
}

const TIENE_SUELDO: readonly ModalidadPago[] = ["sueldo", "mixta"];

/**
 * Lo que le toca a un barbero por un periodo.
 * - Sueldo: cada acuerdo con sueldo cuenta por la parte del periodo en que rigió. Si entró a mitad de
 *   periodo y el sueldo no es proporcional, el primer tramo cuenta desde el inicio del periodo.
 *   Si se le dio de baja a mitad de periodo y el sueldo es proporcional, cuenta hasta ese día.
 * - Faltas: si las reglas lo piden, cada falta resta un día del sueldo (nunca más que el sueldo).
 * - Comisiones: las congeladas en cada cobro, agrupadas por % para que se vea cada tramo.
 * - Se restan las devoluciones que fueron su falla, los adelantos y lo que quedó debiendo antes.
 */
export function calcularLiquidacion(d: DatosLiquidacion): CalculoLiquidacion {
  const lineas: LineaLiquidacion[] = [];
  const largo = d.hasta.getTime() - d.desde.getTime();

  // ── sueldo ──
  let sueldo = 0;
  let sueldoDiario = 0;
  // De baja antes de empezar el periodo: no le toca sueldo. A mitad: se cuenta hasta ese día si el sueldo es proporcional.
  const baja = d.bajaEn ? d.bajaEn.getTime() : Infinity;
  const corteBaja = d.reglas.sueldoProporcional ? baja : baja <= d.desde.getTime() ? baja : Infinity;
  d.tramos.forEach((tramo, i) => {
    const siguiente = Math.min(d.tramos[i + 1]?.desde.getTime() ?? Infinity, corteBaja);
    if (!TIENE_SUELDO.includes(tramo.modalidad) || tramo.sueldoCentavos <= 0) return;
    const primero = i === 0;
    const inicio = primero && !d.reglas.sueldoProporcional ? d.desde.getTime() : Math.max(tramo.desde.getTime(), d.desde.getTime());
    const fin = Math.min(siguiente, d.hasta.getTime());
    if (fin <= inicio) return;
    sueldo += Math.round((tramo.sueldoCentavos * (fin - inicio)) / largo);
    sueldoDiario = Math.round(tramo.sueldoCentavos / Math.max(1, d.dias));
  });
  if (sueldo > 0) {
    const parcial = sueldo !== ultimoSueldo(d.tramos);
    const hastaBaja = corteBaja < d.hasta.getTime();
    lineas.push({ tipo: "sueldo", concepto: "Sueldo", nota: hastaBaja ? "Hasta el día de su baja" : parcial ? "Por los días que rigió" : "Del periodo", montoCentavos: sueldo });
  }

  let faltasCentavos = 0;
  if (d.faltas > 0) {
    if (sueldo > 0 && d.reglas.descontarFaltas) {
      faltasCentavos = Math.min(sueldo, d.faltas * sueldoDiario);
      lineas.push({ tipo: "faltas", concepto: "Faltas sin permiso", nota: d.faltas === 1 ? "1 día" : `${d.faltas} días`, montoCentavos: -faltasCentavos });
    } else {
      lineas.push({ tipo: "faltas", concepto: "Faltas sin permiso", nota: d.faltas === 1 ? "1 día · sin descuento" : `${d.faltas} días · sin descuento`, montoCentavos: 0 });
    }
  }

  // ── comisiones, agrupadas por % ──
  const grupos = new Map<string, { nota: string; servicios: number; centavos: number }>();
  for (const c of d.cobros) {
    if (c.comisionCentavos <= 0) continue;
    const clave = c.modalidad === "comisionServicio" ? "servicio" : `${c.porcentajeComision}`;
    const grupo = grupos.get(clave) ?? { nota: clave === "servicio" ? "% de cada servicio" : `${c.porcentajeComision} %`, servicios: 0, centavos: 0 };
    grupo.servicios += 1;
    grupo.centavos += c.comisionCentavos;
    grupos.set(clave, grupo);
  }
  let comisiones = 0;
  for (const g of grupos.values()) {
    comisiones += g.centavos;
    lineas.push({ tipo: "comisiones", concepto: "Comisiones", nota: `${cuenta(g.servicios, "servicio", "servicios")} · ${g.nota}`, montoCentavos: g.centavos });
  }
  const sinComision = d.cobros.filter((c) => c.comisionCentavos <= 0).length;
  if (sinComision > 0 && grupos.size === 0) {
    lineas.push({ tipo: "servicios", concepto: "Servicios atendidos", nota: cuenta(sinComision, "servicio", "servicios"), montoCentavos: 0 });
  }

  // ── lo que se descuenta ──
  let devoluciones = 0;
  for (const dev of d.devoluciones) {
    if (dev.comisionPerdidaCentavos <= 0) continue;
    devoluciones += dev.comisionPerdidaCentavos;
    lineas.push({ tipo: "devolucion", concepto: "Devolución", nota: `${dev.nota} · falla suya`, montoCentavos: -dev.comisionPerdidaCentavos });
  }
  const adelantos = d.adelantosCentavos.reduce((a, b) => a + b, 0);
  if (adelantos > 0) {
    lineas.push({ tipo: "adelantos", concepto: "Adelantos", nota: cuenta(d.adelantosCentavos.length, "adelanto", "adelantos"), montoCentavos: -adelantos });
  }
  const saldo = Math.min(0, d.saldoAnteriorCentavos);
  if (saldo < 0) lineas.push({ tipo: "saldo", concepto: "Saldo anterior", nota: "Quedó debiendo del periodo pasado", montoCentavos: saldo });

  return {
    servicios: d.cobros.length,
    sueldoCentavos: sueldo,
    faltasCentavos,
    comisionesCentavos: comisiones,
    devolucionesCentavos: devoluciones,
    adelantosCentavos: adelantos,
    saldoAnteriorCentavos: saldo,
    totalCentavos: sueldo - faltasCentavos + comisiones - devoluciones - adelantos + saldo,
    lineas,
  };
}

/** Texto corto del acuerdo, ej. "Comisión fija 40 %". */
export function textoAcuerdo(tramo: Pick<TramoAcuerdo, "modalidad" | "porcentaje"> | null, sueldoTexto: string | null): string {
  if (!tramo) return "Sin acuerdo";
  switch (tramo.modalidad) {
    case "sueldo":
      return sueldoTexto ? `Sueldo fijo ${sueldoTexto}` : "Sueldo fijo";
    case "comisionFija":
      return `Comisión fija ${tramo.porcentaje} %`;
    case "comisionServicio":
      return "Comisión por servicio";
    case "mixta":
      return `${sueldoTexto ? `Sueldo ${sueldoTexto}` : "Sueldo"} + ${tramo.porcentaje} %`;
  }
}

/** Comisión que pierde el barbero al devolver `monto` de un cobro (si fue su falla). */
export function comisionPerdida(cobro: { cobradoCentavos: number; comisionCentavos: number; yaPerdidaCentavos: number }, montoCentavos: number): number {
  if (cobro.cobradoCentavos <= 0) return 0;
  const proporcional = Math.round((cobro.comisionCentavos * montoCentavos) / cobro.cobradoCentavos);
  return Math.max(0, Math.min(proporcional, cobro.comisionCentavos - cobro.yaPerdidaCentavos));
}

function ultimoSueldo(tramos: TramoAcuerdo[]): number {
  const ultimo = tramos.at(-1);
  return ultimo && TIENE_SUELDO.includes(ultimo.modalidad) ? ultimo.sueldoCentavos : 0;
}

function cuenta(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}
