import { describe, expect, it } from "vitest";
import { ErrorValidacion } from "../../../src/compartido/dominio/errores/error-dominio.js";
import { RangoTiempo } from "../../../src/compartido/dominio/objetos-valor/rango-tiempo.js";
import { instanteDesdeHoraLocal } from "../../../src/compartido/dominio/objetos-valor/zona-horaria.js";
import {
  calcularHorarios,
  type ParametrosCalculoHorarios,
} from "../../../src/modulos/disponibilidad/dominio/calculos/calcular-horarios.js";
import { FranjaLaboral } from "../../../src/modulos/disponibilidad/dominio/objetos-valor/franja-laboral.js";

const ZONA = "America/La_Paz";
const FECHA = "2026-12-03";
const h = (hora: number, minuto = 0) => hora * 60 + minuto;
const local = (minutos: number, fecha = FECHA) => instanteDesdeHoraLocal(fecha, minutos, ZONA);
const ocupado = (desde: number, hasta: number) => RangoTiempo.crear(local(desde), local(hasta));

function calcular(cambios: Partial<ParametrosCalculoHorarios> = {}) {
  return calcularHorarios({
    fecha: FECHA,
    zonaHoraria: ZONA,
    franjas: [FranjaLaboral.crear(h(9), h(12))],
    ocupados: [],
    duracionMin: 30,
    intervaloMin: 30,
    ahora: local(h(6), "2026-12-01"), // dos días antes: nada queda fuera por anticipación
    anticipacionMinimaMin: 60,
    ...cambios,
  });
}

const horas = (r: ReturnType<typeof calcular>) => r.map((c) => c.minutoLocal);
const libres = (r: ReturnType<typeof calcular>) => r.filter((c) => c.disponible).map((c) => c.minutoLocal);

describe("calcularHorarios", () => {
  it("genera horarios cada 30 min dentro de la franja", () => {
    expect(horas(calcular())).toEqual([h(9), h(9, 30), h(10), h(10, 30), h(11), h(11, 30)]);
  });

  it("el servicio completo debe caber antes del cierre", () => {
    expect(horas(calcular({ duracionMin: 60 }))).toEqual([h(9), h(9, 30), h(10), h(10, 30), h(11)]);
  });

  it("los instantes salen en UTC correctos (09:00 La Paz = 13:00 UTC)", () => {
    const [primero] = calcular();
    expect(primero?.horario.inicio.toISOString()).toBe("2026-12-03T13:00:00.000Z");
    expect(primero?.horario.fin.toISOString()).toBe("2026-12-03T13:30:00.000Z");
  });

  it("marca como no disponible lo que choca con una reserva, sin ocultarlo", () => {
    const r = calcular({ ocupados: [ocupado(h(10), h(10, 30))] });
    expect(horas(r)).toHaveLength(6);
    expect(libres(r)).toEqual([h(9), h(9, 30), h(10, 30), h(11), h(11, 30)]);
  });

  it("un servicio largo no puede empezar si se pisa con una reserva posterior", () => {
    const r = calcular({ duracionMin: 60, ocupados: [ocupado(h(10), h(10, 30))] });
    // 9:30-10:30 y 10:00-11:00 chocan con 10:00-10:30
    expect(libres(r)).toEqual([h(9), h(10, 30), h(11)]);
  });

  it("reservas pegadas no se consideran choque (10:00 libre si la anterior termina a las 10:00)", () => {
    const r = calcular({ ocupados: [ocupado(h(9, 30), h(10))] });
    expect(libres(r)).toContain(h(10));
    expect(libres(r)).not.toContain(h(9, 30));
  });

  it("respeta descansos con varias franjas en el día", () => {
    const r = calcular({
      franjas: [FranjaLaboral.crear(h(9), h(10)), FranjaLaboral.crear(h(15), h(16))],
    });
    expect(horas(r)).toEqual([h(9), h(9, 30), h(15), h(15, 30)]);
  });

  it("no duplica horarios si las franjas se solapan, y los devuelve ordenados", () => {
    const r = calcular({
      franjas: [FranjaLaboral.crear(h(10), h(11)), FranjaLaboral.crear(h(9), h(10, 30))],
    });
    expect(horas(r)).toEqual([h(9), h(9, 30), h(10), h(10, 30)]);
  });

  it("no ofrece horarios pasados ni dentro de la anticipación mínima", () => {
    // Son las 9:10 del mismo día; con 60 min de anticipación lo primero es 10:30.
    const r = calcular({ ahora: local(h(9, 10)) });
    expect(horas(r)).toEqual([h(10, 30), h(11), h(11, 30)]);
  });

  it("sin anticipación, ofrece desde el instante actual", () => {
    const r = calcular({ ahora: local(h(10)), anticipacionMinimaMin: 0 });
    expect(horas(r)[0]).toBe(h(10));
  });

  it("devuelve vacío si el barbero no trabaja ese día", () => {
    expect(calcular({ franjas: [] })).toEqual([]);
  });

  it("los bloqueos (ej. almuerzo extendido) también ocupan", () => {
    const r = calcular({ ocupados: [ocupado(h(11), h(12))] });
    expect(libres(r)).toEqual([h(9), h(9, 30), h(10), h(10, 30)]);
  });

  it("rechaza parámetros inválidos", () => {
    expect(() => calcular({ duracionMin: 0 })).toThrow(ErrorValidacion);
    expect(() => calcular({ intervaloMin: -30 })).toThrow(ErrorValidacion);
    expect(() => calcular({ anticipacionMinimaMin: -1 })).toThrow(ErrorValidacion);
    expect(() => FranjaLaboral.crear(h(12), h(9))).toThrow(ErrorValidacion);
  });
});
