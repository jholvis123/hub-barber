import { describe, expect, it } from "vitest";
import { RegistrarDevolucion } from "../../../src/application/caja/casos/registrar-devolucion.js";
import type { CobroDevolvible, NuevaDevolucion } from "../../../src/application/caja/puertos/repositorio-devoluciones.js";
import { LiquidarPagos } from "../../../src/application/pagos/casos/liquidar-pagos.js";
import type {
  CierreLeido,
  LiquidacionLeida,
  PendientesLiquidar,
  RepositorioLiquidaciones,
} from "../../../src/application/pagos/puertos/repositorio-liquidaciones.js";
import { reglasPorDefecto, exigirPermiso, type ReglasBarberia } from "../../../src/domain/barberias/reglas-barberia.js";
import { ErrorConflicto, ErrorNoAutorizado, ErrorReglaNegocio, ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";
import { calcularLiquidacion, comisionPerdida, type DatosLiquidacion } from "../../../src/domain/pagos/liquidacion.js";
import { diasEntre, etiquetaPeriodo, inicioPeriodoActual } from "../../../src/domain/pagos/periodo.js";

const BARBERIA = "11111111-1111-4111-8111-111111111111";
const MATEO = "22222222-2222-4222-8222-222222222222";
const SOFIA = "33333333-3333-4333-8333-333333333333";
const ZONA = "America/La_Paz";
const auditoria = { registrar: async () => {} };
const dueno = { administradorId: "dueno-1", ip: null, rol: "DUENO" as const };
const cajero = { administradorId: "caja-1", ip: null, rol: "CAJERO" as const };

// Diciembre 2026 en La Paz (UTC−4).
const DIC = new Date("2026-12-01T04:00:00Z");
const ENE = new Date("2027-01-01T04:00:00Z");
const base: DatosLiquidacion = {
  desde: DIC,
  hasta: ENE,
  dias: 31,
  tramos: [],
  cobros: [],
  devoluciones: [],
  adelantosCentavos: [],
  faltas: 0,
  saldoAnteriorCentavos: 0,
  reglas: { sueldoProporcional: true, descontarFaltas: true },
};

describe("periodos de pago", () => {
  it("el periodo actual empieza el lunes, el 1 o el 16, o el 1 del mes", () => {
    const viernes18 = new Date("2026-12-18T20:00:00Z");
    expect(inicioPeriodoActual(viernes18, "semanal", ZONA)).toBe("2026-12-14");
    expect(inicioPeriodoActual(new Date("2026-12-20T20:00:00Z"), "semanal", ZONA)).toBe("2026-12-14"); // domingo
    expect(inicioPeriodoActual(viernes18, "quincenal", ZONA)).toBe("2026-12-16");
    expect(inicioPeriodoActual(new Date("2026-12-10T20:00:00Z"), "quincenal", ZONA)).toBe("2026-12-01");
    expect(inicioPeriodoActual(viernes18, "mensual", ZONA)).toBe("2026-12-01");
  });

  it("nombres y días de cada periodo", () => {
    expect(etiquetaPeriodo("2026-12-01", "2027-01-01")).toBe("Diciembre 2026");
    expect(etiquetaPeriodo("2026-12-01", "2026-12-16")).toBe("1 al 15 dic");
    expect(etiquetaPeriodo("2026-12-28", "2027-01-04")).toBe("28 dic al 3 ene");
    expect(diasEntre("2026-12-01", "2027-01-01")).toBe(31);
  });
});

describe("liquidación de un barbero", () => {
  it("comisiones agrupadas por %, menos devoluciones por su falla y adelantos", () => {
    const r = calcularLiquidacion({
      ...base,
      tramos: [{ modalidad: "comisionFija", sueldoCentavos: 0, porcentaje: 40, desde: new Date("2026-11-01T04:00:00Z") }],
      cobros: [
        { modalidad: "comisionFija", porcentajeComision: 35, comisionCentavos: 1750 },
        { modalidad: "comisionFija", porcentajeComision: 40, comisionCentavos: 2000 },
        { modalidad: "comisionFija", porcentajeComision: 40, comisionCentavos: 1600 },
      ],
      devoluciones: [{ comisionPerdidaCentavos: 800, nota: "Corte de Raúl · 14/12" }],
      adelantosCentavos: [5000, 5000],
    });
    expect(r).toMatchObject({ servicios: 3, sueldoCentavos: 0, comisionesCentavos: 5350, devolucionesCentavos: 800, adelantosCentavos: 10000, totalCentavos: -5450 });
    expect(r.lineas.map((l) => [l.tipo, l.nota, l.montoCentavos])).toEqual([
      ["comisiones", "1 servicio · 35 %", 1750],
      ["comisiones", "2 servicios · 40 %", 3600],
      ["devolucion", "Corte de Raúl · 14/12 · falla suya", -800],
      ["adelantos", "2 adelantos", -10000],
    ]);
  });

  it("sueldo completo, y por días si entró a mitad de periodo", () => {
    const sueldo = { modalidad: "sueldo" as const, sueldoCentavos: 310000, porcentaje: 0 };
    expect(calcularLiquidacion({ ...base, tramos: [{ ...sueldo, desde: new Date("2026-10-01T04:00:00Z") }] }).sueldoCentavos).toBe(310000);
    // Entró el 22: 10 de 31 días.
    const entro22 = [{ ...sueldo, desde: new Date("2026-12-22T04:00:00Z") }];
    expect(calcularLiquidacion({ ...base, tramos: entro22 }).sueldoCentavos).toBe(100000);
    // Si el sueldo no es proporcional, cobra el periodo completo.
    expect(calcularLiquidacion({ ...base, tramos: entro22, reglas: { ...base.reglas, sueldoProporcional: false } }).sueldoCentavos).toBe(310000);
  });

  it("dado de baja a mitad de periodo: sueldo hasta ese día; antes del periodo, nada", () => {
    const tramos = [{ modalidad: "sueldo" as const, sueldoCentavos: 310000, porcentaje: 0, desde: new Date("2026-10-01T04:00:00Z") }];
    // Baja el 11: 10 de 31 días.
    const r = calcularLiquidacion({ ...base, tramos, bajaEn: new Date("2026-12-11T04:00:00Z") });
    expect(r.sueldoCentavos).toBe(100000);
    expect(r.lineas[0]).toMatchObject({ tipo: "sueldo", nota: "Hasta el día de su baja", montoCentavos: 100000 });
    // Mixta: el sueldo se corta, las comisiones de lo que atendió se pagan enteras.
    const mixta = calcularLiquidacion({ ...base, tramos: [{ ...tramos[0]!, modalidad: "mixta", porcentaje: 10 }], bajaEn: new Date("2026-12-11T04:00:00Z"),
      cobros: [{ modalidad: "mixta", porcentajeComision: 10, comisionCentavos: 300 }] });
    expect(mixta.totalCentavos).toBe(100300);
    expect(calcularLiquidacion({ ...base, tramos, bajaEn: new Date("2026-11-20T04:00:00Z") }).sueldoCentavos).toBe(0);
    // Sueldo no proporcional: si estuvo algún día del periodo, cobra el periodo entero.
    const fijo = { ...base.reglas, sueldoProporcional: false };
    expect(calcularLiquidacion({ ...base, tramos, reglas: fijo, bajaEn: new Date("2026-12-11T04:00:00Z") }).sueldoCentavos).toBe(310000);
    expect(calcularLiquidacion({ ...base, tramos, reglas: fijo, bajaEn: new Date("2026-11-20T04:00:00Z") }).sueldoCentavos).toBe(0);
  });

  it("un cambio a mitad de mes se paga por tramos", () => {
    const r = calcularLiquidacion({
      ...base,
      tramos: [
        { modalidad: "sueldo", sueldoCentavos: 310000, porcentaje: 0, desde: new Date("2026-10-01T04:00:00Z") },
        { modalidad: "comisionFija", sueldoCentavos: 0, porcentaje: 40, desde: new Date("2026-12-16T04:00:00Z") },
      ],
      cobros: [{ modalidad: "comisionFija", porcentajeComision: 40, comisionCentavos: 2000 }],
    });
    expect(r.sueldoCentavos).toBe(150000);
    expect(r.lineas[0]).toMatchObject({ tipo: "sueldo", nota: "Por los días que rigió" });
    expect(r.totalCentavos).toBe(152000);
  });

  it("las faltas restan un día de sueldo; con comisión no se descuentan", () => {
    const sueldo = [{ modalidad: "sueldo" as const, sueldoCentavos: 310000, porcentaje: 0, desde: new Date("2026-10-01T04:00:00Z") }];
    expect(calcularLiquidacion({ ...base, tramos: sueldo, faltas: 2 })).toMatchObject({ faltasCentavos: 20000, totalCentavos: 290000 });
    expect(calcularLiquidacion({ ...base, tramos: sueldo, faltas: 2, reglas: { ...base.reglas, descontarFaltas: false } }).totalCentavos).toBe(310000);
    const comision = calcularLiquidacion({ ...base, faltas: 1, cobros: [{ modalidad: "comisionFija", porcentajeComision: 40, comisionCentavos: 2000 }] });
    expect(comision.faltasCentavos).toBe(0);
    expect(comision.lineas.find((l) => l.tipo === "faltas")).toMatchObject({ nota: "1 día · sin descuento", montoCentavos: 0 });
  });

  it("lo que quedó debiendo se descuenta del periodo siguiente", () => {
    const r = calcularLiquidacion({ ...base, cobros: [{ modalidad: "comisionFija", porcentajeComision: 40, comisionCentavos: 9000 }], saldoAnteriorCentavos: -5450 });
    expect(r.totalCentavos).toBe(3550);
    expect(r.lineas.at(-1)).toMatchObject({ tipo: "saldo", montoCentavos: -5450 });
  });

  it("con sueldo fijo los servicios se cuentan pero no suman", () => {
    const r = calcularLiquidacion({ ...base, cobros: [{ modalidad: "sueldo", porcentajeComision: 0, comisionCentavos: 0 }] });
    expect(r.lineas).toEqual([{ tipo: "servicios", concepto: "Servicios atendidos", nota: "1 servicio", montoCentavos: 0 }]);
  });

  it("la comisión perdida es proporcional a lo devuelto y nunca más que la comisión", () => {
    const cobro = { cobradoCentavos: 4000, comisionCentavos: 1600, yaPerdidaCentavos: 0 };
    expect(comisionPerdida(cobro, 2000)).toBe(800);
    expect(comisionPerdida({ ...cobro, yaPerdidaCentavos: 1200 }, 2000)).toBe(400);
    expect(comisionPerdida({ ...cobro, cobradoCentavos: 0 }, 1)).toBe(0);
  });
});

// ── devoluciones ──

function devoluciones(cobro: Partial<CobroDevolvible> | null, caja: { cajaId: string; esperadoCentavos: number } | null = { cajaId: "caja", esperadoCentavos: 20000 }) {
  const guardadas: NuevaDevolucion[] = [];
  const reglas = reglasPorDefecto();
  const caso = new RegistrarDevolucion({
    devoluciones: {
      cobroDeReserva: async () =>
        cobro && {
          id: "cobro-1", barberoId: MATEO, metodo: "EFECTIVO", cobradoCentavos: 4000, comisionCentavos: 1600,
          devueltoCentavos: 0, perdidaCentavos: 0, cliente: "Raúl", servicio: "Corte", ...cobro,
        },
      registrar: async (d) => void guardadas.push(d),
    },
    caja: { efectivoEnCaja: async () => caja },
    reglas: { exigir: async (_b, rol, accion) => exigirPermiso(reglas, rol, accion) },
    monedaDe: async () => "BOB",
    auditoria,
    reloj: { ahora: () => new Date("2026-12-18T20:00:00Z") },
  });
  return { caso, guardadas };
}

describe("devolver dinero de una cita cobrada", () => {
  it("en efectivo sale de la caja; si fue su falla, el barbero pierde la comisión de lo devuelto", async () => {
    const { caso, guardadas } = devoluciones({});
    const r = await caso.ejecutar(dueno, BARBERIA, "reserva", { montoCentavos: 2000, culpaBarbero: true, nota: null });
    expect(r).toMatchObject({ devueltoCentavos: 2000, comisionPerdidaCentavos: 800, deCaja: true });
    expect(guardadas[0]).toMatchObject({ barberoId: MATEO, salida: { cajaId: "caja", nota: "Raúl · Corte" }, comisionPerdidaCentavos: 800 });
  });

  it("si no fue su falla conserva la comisión; por QR no toca la caja", async () => {
    const { caso, guardadas } = devoluciones({ metodo: "QR" }, null);
    const r = await caso.ejecutar(dueno, BARBERIA, "reserva", { montoCentavos: 4000, culpaBarbero: false, nota: "Se quejó del degradado" });
    expect(r).toMatchObject({ comisionPerdidaCentavos: 0, deCaja: false });
    expect(guardadas[0]?.salida).toBeNull();
  });

  it("no devuelve más de lo cobrado, ni efectivo sin caja o sin tanto efectivo", async () => {
    await expect(devoluciones({ devueltoCentavos: 3000 }).caso.ejecutar(dueno, BARBERIA, "r", { montoCentavos: 2000, culpaBarbero: false, nota: null })).rejects.toThrow(ErrorValidacion);
    await expect(devoluciones({ devueltoCentavos: 4000 }).caso.ejecutar(dueno, BARBERIA, "r", { montoCentavos: 1, culpaBarbero: false, nota: null })).rejects.toThrow(ErrorReglaNegocio);
    await expect(devoluciones({}, null).caso.ejecutar(dueno, BARBERIA, "r", { montoCentavos: 1000, culpaBarbero: false, nota: null })).rejects.toThrow("abre la caja");
    await expect(devoluciones({}, { cajaId: "c", esperadoCentavos: 500 }).caso.ejecutar(dueno, BARBERIA, "r", { montoCentavos: 1000, culpaBarbero: false, nota: null })).rejects.toThrow("No hay tanto efectivo");
  });

  it("el cajero no devuelve si el superadmin no se lo permite", async () => {
    await expect(devoluciones({}).caso.ejecutar(cajero, BARBERIA, "r", { montoCentavos: 1000, culpaBarbero: false, nota: null })).rejects.toThrow(ErrorNoAutorizado);
  });
});

// ── liquidar el periodo ──

function repositorioFalso(estado: { cierres: (CierreLeido & { liquidaciones: LiquidacionLeida[] })[]; pendientes: PendientesLiquidar }) {
  const repo: RepositorioLiquidaciones = {
    barberia: async () => ({ nombre: "La Mafia", moneda: "BOB", zonaHoraria: ZONA }),
    barberos: async () => [
      { id: MATEO, nombre: "Mateo", activo: true, inactivoDesde: null },
      { id: SOFIA, nombre: "Sofía", activo: true, inactivoDesde: null },
    ],
    ultimoCierre: async () => estado.cierres.at(-1) ?? null,
    cierrePorDesde: async (_b, desde) => estado.cierres.find((c) => c.desde.getTime() === desde.getTime()) ?? null,
    cierres: async () =>
      [...estado.cierres].reverse().map((c) => ({
        ...c, totalCentavos: c.liquidaciones.reduce((a, l) => a + l.totalCentavos, 0), liquidaciones: c.liquidaciones.length, pagadas: 0,
      })),
    pendientes: async (_b, _corte, barberoId) => ({
      cobros: estado.pendientes.cobros.filter((c) => !barberoId || c.barberoId === barberoId),
      devoluciones: estado.pendientes.devoluciones.filter((c) => !barberoId || c.barberoId === barberoId),
      adelantos: estado.pendientes.adelantos.filter((c) => !barberoId || c.barberoId === barberoId),
    }),
    acuerdos: async (_b, _h, barberoId) =>
      [
        { barberoId: MATEO, modalidad: "comisionFija" as const, sueldoCentavos: 0, porcentaje: 40, desde: new Date("2026-11-01T04:00:00Z") },
        { barberoId: SOFIA, modalidad: "sueldo" as const, sueldoCentavos: 310000, porcentaje: 0, desde: new Date("2026-11-01T04:00:00Z") },
      ].filter((a) => !barberoId || a.barberoId === barberoId),
    liquidaciones: async (cierreId) => estado.cierres.find((c) => c.id === cierreId)?.liquidaciones ?? [],
    historial: async (_b, barberoId) =>
      [...estado.cierres].reverse().flatMap((c) => c.liquidaciones.filter((l) => l.barbero.id === barberoId).map((l) => ({ ...l, cierre: c }))),
    cerrar: async (d) => {
      if (estado.cierres.some((c) => c.desde.getTime() === d.desde.getTime())) throw new ErrorConflicto("Este periodo ya se cerró");
      const id = `cierre-${estado.cierres.length + 1}`;
      estado.cierres.push({
        id, periodo: d.periodo, desde: d.desde, hasta: d.hasta, cerradoEn: d.en,
        liquidaciones: d.liquidaciones.map((l, i) => ({
          id: `${id}-${i}`, cierreId: id, barbero: { id: l.barberoId, nombre: l.barberoId === MATEO ? "Mateo" : "Sofía" },
          acuerdoTexto: l.acuerdoTexto, servicios: l.servicios, faltas: l.faltas, sueldoCentavos: l.sueldoCentavos,
          totalCentavos: l.totalCentavos, lineas: l.lineas, pagadaEn: null, metodoPago: null,
        })),
      });
      estado.pendientes = { cobros: [], devoluciones: [], adelantos: [] };
      return id;
    },
    marcarPagada: async () => true,
  };
  return repo;
}

function liquidar(ahora: string, reglas: ReglasBarberia = reglasPorDefecto()) {
  const estado = {
    cierres: [] as (CierreLeido & { liquidaciones: LiquidacionLeida[] })[],
    pendientes: {
      cobros: [
        { barberoId: MATEO, modalidad: "comisionFija", porcentajeComision: 40, comisionCentavos: 2000 },
        { barberoId: SOFIA, modalidad: "sueldo", porcentajeComision: 0, comisionCentavos: 0 },
      ],
      devoluciones: [],
      adelantos: [{ barberoId: MATEO, montoCentavos: 5000 }],
    } as PendientesLiquidar,
  };
  const caso = new LiquidarPagos({
    repositorio: repositorioFalso(estado),
    reglas: { obtener: async () => reglas, exigir: async (_b, rol, accion) => exigirPermiso(reglas, rol, accion) },
    auditoria,
    reloj: { ahora: () => new Date(ahora) },
  });
  return { caso, estado };
}

describe("pagos del equipo", () => {
  it("muestra el periodo abierto con lo que va sumando cada barbero", async () => {
    const { caso } = liquidar("2026-12-18T20:00:00Z");
    const vista = await caso.equipo(dueno, BARBERIA);
    expect(vista.periodo).toMatchObject({ desde: "2026-12-01", hasta: "2026-12-31", etiqueta: "Diciembre 2026", cerrado: false, puedeCerrar: false });
    expect(vista.liquidaciones.map((l) => [l.barbero.nombre, l.acuerdoTexto, l.totalCentavos, l.debe])).toEqual([
      ["Mateo", "Comisión fija 40 %", -3000, true],
      ["Sofía", "Sueldo fijo Bs\u00a03.100", 310000, false],
    ]);
    expect(vista.totalCentavos).toBe(307000);
  });

  it("se cierra desde el último día; las faltas descuentan y el saldo negativo pasa al siguiente", async () => {
    const { caso, estado } = liquidar("2026-12-31T15:00:00Z");
    await expect(liquidar("2026-12-18T20:00:00Z").caso.cerrarPeriodo(dueno, BARBERIA, { desde: "2026-12-01", faltas: {} })).rejects.toThrow("31/12");
    await expect(caso.cerrarPeriodo(dueno, BARBERIA, { desde: "2026-11-01", faltas: {} })).rejects.toThrow(ErrorConflicto);

    const cerrada = await caso.cerrarPeriodo(dueno, BARBERIA, { desde: "2026-12-01", faltas: { [SOFIA]: 1 } });
    expect(cerrada.periodo).toMatchObject({ cerrado: true, desde: "2026-12-01" });
    expect(cerrada.liquidaciones.find((l) => l.barbero.id === SOFIA)?.totalCentavos).toBe(300000);
    expect(estado.cierres).toHaveLength(1);

    // El periodo siguiente empieza donde terminó el cerrado, con lo que Mateo quedó debiendo.
    const enero = await caso.equipo(dueno, BARBERIA);
    expect(enero.periodo).toMatchObject({ desde: "2027-01-01", etiqueta: "Enero 2027", cerrado: false });
    expect(enero.liquidaciones.find((l) => l.barbero.id === MATEO)).toMatchObject({ totalCentavos: -3000 });
    expect(enero.periodos.map((p) => [p.etiqueta, p.cerrado])).toEqual([["Enero 2027", false], ["Diciembre 2026", true]]);
    expect((await caso.equipo(dueno, BARBERIA, "2026-12-01")).periodo.cerrado).toBe(true);
  });

  it("el barbero ve solo lo suyo, si el superadmin lo permite", async () => {
    const { caso } = liquidar("2026-12-18T20:00:00Z");
    const mios = await caso.misPagos({ id: "a", nombre: "Mateo", correo: "m@x.bo", rol: "BARBERO", barberiaId: BARBERIA, barberoId: MATEO });
    expect(mios.actual).toMatchObject({ barbero: { id: MATEO }, servicios: 1, totalCentavos: -3000 });

    const sinPermiso = reglasPorDefecto();
    sinPermiso.permisos.verGananciasPropias.BARBERO = false;
    await expect(
      liquidar("2026-12-18T20:00:00Z", sinPermiso).caso.misPagos({ id: "a", nombre: "Mateo", correo: "m@x.bo", rol: "BARBERO", barberiaId: BARBERIA, barberoId: MATEO }),
    ).rejects.toThrow(ErrorNoAutorizado);
    await expect(caso.equipo(cajero, BARBERIA)).rejects.toThrow(ErrorNoAutorizado);
  });
});
