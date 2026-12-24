import { describe, expect, it } from "vitest";
import { AdministrarCaja } from "../../../src/application/caja/casos/administrar-caja.js";
import { CerrarCita } from "../../../src/application/caja/casos/cerrar-cita.js";
import type { CajaLeida, CobroDeCaja, RepositorioCaja, SalidaDeCaja } from "../../../src/application/caja/puertos/repositorio-caja.js";
import type { NuevoCobro } from "../../../src/application/caja/puertos/repositorio-cobros.js";
import { AdministrarAcuerdos } from "../../../src/application/pagos/casos/administrar-acuerdos.js";
import type { AcuerdoGuardado } from "../../../src/application/pagos/puertos/repositorio-acuerdos.js";
import { cierreCaja } from "../../../src/application/bot-whatsapp/mensajes/textos-caja.js";
import { reglasPorDefecto, type ReglasBarberia } from "../../../src/domain/barberias/reglas-barberia.js";
import { diferenciaAlContar, efectivoEsperado } from "../../../src/domain/caja/caja.js";
import { Dinero } from "../../../src/domain/compartido/dinero.js";
import { ErrorConflicto, ErrorNoAutorizado, ErrorReglaNegocio, ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";
import { RangoTiempo } from "../../../src/domain/compartido/rango-tiempo.js";
import { validarAcuerdo, type AcuerdoPago } from "../../../src/domain/pagos/acuerdo-pago.js";
import { calcularCobro } from "../../../src/domain/pagos/comision.js";
import { inicioPeriodoSiguiente } from "../../../src/domain/pagos/periodo.js";
import type { EstadoReserva } from "../../../src/domain/reservas/estado-reserva.js";
import { Reserva } from "../../../src/domain/reservas/reserva.js";
import { exigirPermiso } from "../../../src/domain/barberias/reglas-barberia.js";

const BARBERIA = "11111111-1111-4111-8111-111111111111";
const MATEO = "22222222-2222-4222-8222-222222222222";
const DIEGO = "33333333-3333-4333-8333-333333333333";
const CORTE = "44444444-4444-4444-8444-444444444444";
const BARBA = "55555555-5555-4555-8555-555555555555";
const AHORA = new Date("2026-12-18T20:00:00Z");
const reloj = { ahora: () => AHORA };
const auditoria = { registrar: async () => {} };
const cajero = { administradorId: "caja-1", ip: null, rol: "CAJERO" as const };
const dueno = { administradorId: "dueno-1", ip: null, rol: "DUENO" as const };

const fija = (porcentaje: number): AcuerdoPago => ({ modalidad: "comisionFija", sueldoCentavos: 0, porcentaje, porcentajes: {} });

describe("comisión al cobrar", () => {
  const datos = { precioCentavos: 5000, descuentoCentavos: 1000, descuentoPor: "dueno" as const, servicioId: CORTE };

  it("sobre lo cobrado: el barbero también absorbe el descuento", () => {
    expect(calcularCobro(datos, fija(40), "cobrado")).toEqual({ cobradoCentavos: 4000, porcentajeComision: 40, baseComisionCentavos: 4000, comisionCentavos: 1600 });
  });

  it("sobre el precio normal: el descuento lo pone la barbería", () => {
    expect(calcularCobro(datos, fija(40), "precioNormal").comisionCentavos).toBe(2000);
  });

  it("según quién: si lo dio el barbero, sale de su comisión", () => {
    expect(calcularCobro(datos, fija(40), "segunQuien").comisionCentavos).toBe(2000);
    expect(calcularCobro({ ...datos, descuentoPor: "barbero" }, fija(40), "segunQuien").comisionCentavos).toBe(1600);
  });

  it("por servicio, sueldo fijo y sin acuerdo", () => {
    const porServicio: AcuerdoPago = { modalidad: "comisionServicio", sueldoCentavos: 0, porcentaje: 0, porcentajes: { [BARBA]: 50 } };
    expect(calcularCobro({ ...datos, servicioId: BARBA }, porServicio, "cobrado").comisionCentavos).toBe(2000);
    expect(calcularCobro(datos, porServicio, "cobrado").comisionCentavos).toBe(0);
    expect(calcularCobro(datos, { modalidad: "sueldo", sueldoCentavos: 300000, porcentaje: 0, porcentajes: {} }, "cobrado").comisionCentavos).toBe(0);
    expect(calcularCobro(datos, null, "cobrado")).toMatchObject({ cobradoCentavos: 4000, comisionCentavos: 0, baseComisionCentavos: 0 });
  });

  it("por servicio: la excepción del barbero manda; si no tiene, el % del servicio; si tampoco, 0", () => {
    const porServicio: AcuerdoPago = { modalidad: "comisionServicio", sueldoCentavos: 0, porcentaje: 0, porcentajes: { [BARBA]: 50, [CORTE]: 0 } };
    expect(calcularCobro({ ...datos, servicioId: BARBA, porcentajeServicio: 30 }, porServicio, "cobrado").comisionCentavos).toBe(2000);
    expect(calcularCobro({ ...datos, porcentajeServicio: 40 }, porServicio, "cobrado").comisionCentavos).toBe(0);
    const soloBarberia: AcuerdoPago = { ...porServicio, porcentajes: {} };
    expect(calcularCobro({ ...datos, porcentajeServicio: 40 }, soloBarberia, "cobrado").comisionCentavos).toBe(1600);
    expect(calcularCobro({ ...datos, porcentajeServicio: null }, soloBarberia, "cobrado").comisionCentavos).toBe(0);
    // Las otras formas de pago no miran el % del servicio.
    expect(calcularCobro({ ...datos, porcentajeServicio: 90 }, fija(40), "cobrado").comisionCentavos).toBe(1600);
  });

  it("no deja descontar más que el precio ni descontar sin decir quién", () => {
    expect(() => calcularCobro({ ...datos, descuentoCentavos: 6000 }, null, "cobrado")).toThrow(ErrorValidacion);
    expect(() => calcularCobro({ ...datos, descuentoPor: null }, null, "cobrado")).toThrow(ErrorValidacion);
  });
});

describe("acuerdos de pago", () => {
  const reglas = reglasPorDefecto();
  const servicios = new Set([CORTE, BARBA]);

  it("guarda solo los campos de su modalidad", () => {
    const conMixta: ReglasBarberia = { ...reglas, pagos: { ...reglas.pagos, modalidades: { ...reglas.pagos.modalidades, mixta: true } } };
    expect(validarAcuerdo({ modalidad: "mixta", sueldoCentavos: 150000, porcentaje: 20, porcentajes: { [CORTE]: 40 } }, conMixta, servicios))
      .toEqual({ modalidad: "mixta", sueldoCentavos: 150000, porcentaje: 20, porcentajes: {} });
  });

  it("rechaza lo que no cuadra", () => {
    expect(() => validarAcuerdo(fija(0), reglas, servicios)).toThrow(ErrorValidacion);
    expect(() => validarAcuerdo({ modalidad: "comisionServicio", sueldoCentavos: 0, porcentaje: 0, porcentajes: { otro: 40 } }, reglas, servicios)).toThrow(ErrorValidacion);
    // Por defecto la mixta está apagada.
    expect(() => validarAcuerdo({ modalidad: "mixta", sueldoCentavos: 1000, porcentaje: 10, porcentajes: {} }, reglas, servicios)).toThrow(/no usa/);
  });

  it("por servicio: sin excepciones usa el % de cada servicio; un 0 también es excepción", () => {
    const sinExcepciones = { modalidad: "comisionServicio" as const, sueldoCentavos: 0, porcentaje: 0, porcentajes: {} };
    expect(validarAcuerdo(sinExcepciones, reglas, servicios)).toEqual(sinExcepciones);
    expect(validarAcuerdo({ ...sinExcepciones, porcentajes: { [CORTE]: 0, [BARBA]: 45 } }, reglas, servicios).porcentajes).toEqual({ [CORTE]: 0, [BARBA]: 45 });
  });

  it("el periodo siguiente empieza el lunes, el 1 o el 16, o el 1 del mes", () => {
    // Viernes 18 de diciembre, 16:00 en La Paz.
    expect(inicioPeriodoSiguiente(AHORA, "semanal", "America/La_Paz")).toBe("2026-12-21");
    expect(inicioPeriodoSiguiente(AHORA, "quincenal", "America/La_Paz")).toBe("2027-01-01");
    expect(inicioPeriodoSiguiente(new Date("2026-12-05T15:00:00Z"), "quincenal", "America/La_Paz")).toBe("2026-12-16");
    expect(inicioPeriodoSiguiente(AHORA, "mensual", "America/La_Paz")).toBe("2027-01-01");
    // Un lunes: el siguiente lunes, no el mismo día.
    expect(inicioPeriodoSiguiente(new Date("2026-12-21T15:00:00Z"), "semanal", "America/La_Paz")).toBe("2026-12-28");
  });

  function casoAcuerdos(reglas: ReglasBarberia) {
    const filas: AcuerdoGuardado[] = [];
    const caso = new AdministrarAcuerdos({
      repositorio: {
        vigente: async (_b, barbero, en) => filas.filter((f) => f.barberoId === barbero && f.desde <= en).at(-1) ?? null,
        programado: async (_b, barbero, en) => filas.find((f) => f.barberoId === barbero && f.desde > en) ?? null,
        agregar: async (d) => {
          const fila = { ...d.acuerdo, id: String(filas.length), barberoId: d.barberoId, desde: d.desde };
          filas.push(fila);
          return fila;
        },
        quitarProgramados: async (_b, barbero, en) => {
          for (let i = filas.length - 1; i >= 0; i--) if (filas[i]!.barberoId === barbero && filas[i]!.desde > en) filas.splice(i, 1);
        },
        contexto: async (_b, barbero) => (barbero === MATEO ? { zonaHoraria: "America/La_Paz", serviciosIds: [CORTE] } : null),
      },
      reglas: { obtener: async () => reglas, exigir: async (_b, rol, accion) => exigirPermiso(reglas, rol, accion) },
      auditoria,
      reloj,
    });
    return { caso, filas };
  }

  it("el primero rige ya; un cambio espera al próximo periodo si las reglas no permiten cambiar a mitad", async () => {
    const reglas = reglasPorDefecto();
    reglas.pagos.cambiosMitadPeriodo = false;
    const { caso } = casoAcuerdos(reglas);
    expect((await caso.guardar(dueno, BARBERIA, MATEO, fija(40))).vigente?.porcentaje).toBe(40);
    const despues = await caso.guardar(dueno, BARBERIA, MATEO, fija(50));
    expect(despues.vigente?.porcentaje).toBe(40);
    expect(despues.programado).toMatchObject({ porcentaje: 50, desde: new Date("2027-01-01T04:00:00Z") });
    // Otro cambio reemplaza al que esperaba.
    expect((await caso.guardar(dueno, BARBERIA, MATEO, fija(45))).programado?.porcentaje).toBe(45);
  });

  it("con cambios a mitad de periodo (por defecto), rige desde ya", async () => {
    const { caso } = casoAcuerdos(reglasPorDefecto());
    await caso.guardar(dueno, BARBERIA, MATEO, fija(40));
    expect((await caso.guardar(dueno, BARBERIA, MATEO, fija(50))).vigente?.porcentaje).toBe(50);
  });

  it("el cajero no cambia acuerdos", async () => {
    const { caso } = casoAcuerdos(reglasPorDefecto());
    await expect(caso.guardar(cajero, BARBERIA, MATEO, fija(40))).rejects.toThrow(ErrorNoAutorizado);
  });
});

// ─── Cerrar cita y caja ──────────────────────────────────────────────

function reserva(estado: EstadoReserva, inicio = new Date("2026-12-18T19:00:00Z")) {
  return Reserva.reconstruir({
    id: "cita-1",
    barberiaId: BARBERIA,
    barberoId: MATEO,
    clienteId: "cliente",
    servicioId: CORTE,
    horario: RangoTiempo.desdeDuracion(inicio, 30),
    precio: Dinero.deCentavos(5000),
    estado,
    notas: null,
    confirmadaEn: null,
    canceladaEn: null,
  });
}

/** Caja y cobros en memoria, compartidos por los dos casos de uso. */
function mundo(opciones: { estado?: EstadoReserva; reglas?: ReglasBarberia; acuerdo?: AcuerdoPago | null; premioListo?: boolean; porcentajeServicio?: number | null; adelanto?: number } = {}) {
  const reglas = opciones.reglas ?? reglasPorDefecto();
  const cita = reserva(opciones.estado ?? "CONFIRMADA");
  const cobros: (NuevoCobro & { completo: boolean })[] = [];
  const cajas: (CajaLeida & { salidas: SalidaDeCaja[] })[] = [];
  const avisos: string[] = [];

  const repoCaja: RepositorioCaja = {
    actual: async () => cajas.find((c) => !c.cerradaEn) ?? cajas.at(-1) ?? null,
    abierta: async () => cajas.find((c) => !c.cerradaEn) ?? null,
    porId: async (_b, id) => cajas.find((c) => c.id === id) ?? null,
    movimientos: async (cajaId) => ({
      cobros: cobros.filter((c) => c.cajaId === cajaId).map<CobroDeCaja>((c) => ({
        id: c.reservaId, metodo: c.metodo, cobradoCentavos: c.cobradoCentavos, adelantoCentavos: c.adelantoCentavos ?? 0, creadoEn: c.creadoEn, cliente: "Jorge", servicio: "Corte", barbero: "Mateo",
      })),
      salidas: cajas.find((c) => c.id === cajaId)!.salidas,
    }),
    abrir: async (d) => {
      if (cajas.some((c) => !c.cerradaEn)) throw new ErrorConflicto("Ya hay una caja abierta");
      const caja = {
        id: `caja-${cajas.length + 1}`, barberiaId: d.barberiaId, inicialCentavos: d.inicialCentavos, abiertaEn: d.en, abiertaPor: "Ana",
        cerradaEn: null, cerradaPor: null, esperadoCentavos: null, contadoCentavos: null, salidas: [],
      };
      cajas.push(caja);
      return caja;
    },
    agregarSalida: async (d) => {
      cajas.find((c) => c.id === d.cajaId)!.salidas.push({
        id: `s${Math.random()}`, motivo: d.motivo, montoCentavos: d.montoCentavos, nota: d.nota, creadoEn: d.en,
        barbero: d.barberoId ? { id: d.barberoId, nombre: "Diego" } : null,
      });
    },
    cerrar: async (id, d) => {
      Object.assign(cajas.find((c) => c.id === id)!, { cerradaEn: d.en, cerradaPor: "Ana", esperadoCentavos: d.esperadoCentavos, contadoCentavos: d.contadoCentavos });
    },
    reabrir: async (id) => {
      Object.assign(cajas.find((c) => c.id === id)!, { cerradaEn: null, cerradaPor: null, esperadoCentavos: null, contadoCentavos: null });
    },
    barberia: async () => ({ moneda: "BOB", zonaHoraria: "America/La_Paz", nombre: "La Mafia" }),
  };
  const repoCobros = {
    yaCobrada: async () => cobros.length > 0,
    barberoActivo: async (_b: string, id: string) => (id === MATEO ? "Mateo" : id === DIEGO ? "Diego" : null),
    comisionServicio: async () => opciones.porcentajeServicio ?? null,
    registrar: async (c: NuevoCobro, completo: boolean) => void cobros.push({ ...c, completo }),
    porCobrar: async () => [],
  };
  const permisos = { obtener: async () => reglas, exigir: async (_b: string, rol: Parameters<typeof exigirPermiso>[1], accion: Parameters<typeof exigirPermiso>[2]) => exigirPermiso(reglas, rol, accion) };

  const tarjeta = {
    premioListo: opciones.premioListo ?? false,
    movimientos: [] as string[],
    exigirPremio: async () => {
      if (!tarjeta.premioListo) throw new ErrorReglaNegocio("Aún no tiene su premio");
    },
    canjear: async (_a: unknown, _b: string, reservaId: string) => (tarjeta.movimientos.push(`canje:${reservaId}`), null!),
    sumarVisita: async (_a: unknown, _b: string, reservaId: string) => (tarjeta.movimientos.push(`visita:${reservaId}`), null),
  };
  const cerrar = new CerrarCita({
    reservas: { buscarPorId: async () => cita, actualizar: async () => {}, guardarNuevaSiLibre: async () => {} },
    cobros: repoCobros,
    caja: repoCaja,
    acuerdos: { vigente: async () => (opciones.acuerdo === undefined ? { ...fija(40), id: "a", barberoId: MATEO, desde: AHORA } : opciones.acuerdo && { ...opciones.acuerdo, id: "a", barberoId: MATEO, desde: AHORA }) },
    reglas: permisos,
    tarjeta,
    auditoria,
    reloj,
    adelantos: { aprobadoDe: async () => opciones.adelanto ?? 0 },
  });
  const caja = new AdministrarCaja({
    caja: repoCaja,
    cobros: repoCobros,
    dia: { dia: async () => ({ cobros: [], citas: [], adelantosRecibidosCentavos: 0 }) },
    notificador: { cajaCerrada: async (e) => void avisos.push(e.cajaId) },
    auditoria,
    reloj,
  });
  return { cerrar, caja, cobros, cajas, avisos, cita, tarjeta };
}

const sinDescuento = { barberoId: MATEO, metodo: "EFECTIVO" as const, descuentoCentavos: 0, descuentoPor: null, usarPremio: false };

describe("cerrar cita", () => {
  it("marca atendida, cobra en la caja abierta y congela la comisión", async () => {
    const m = mundo();
    await m.caja.abrir(cajero, BARBERIA, 10000);
    const cobro = await m.cerrar.ejecutar(cajero, BARBERIA, "cita-1", sinDescuento);
    expect(cobro).toMatchObject({ cobradoCentavos: 5000, comisionCentavos: 2000, enCaja: true });
    expect(m.cita.estado).toBe("COMPLETADA");
    expect(m.cobros[0]).toMatchObject({ cajaId: "caja-1", completo: true, modalidad: "comisionFija", registradoPorId: "caja-1" });
  });

  it("si ya estaba atendida, solo registra el cobro", async () => {
    const m = mundo({ estado: "COMPLETADA" });
    await m.cerrar.ejecutar(dueno, BARBERIA, "cita-1", { ...sinDescuento, metodo: "QR" });
    expect(m.cobros[0]).toMatchObject({ completo: false, cajaId: null, metodo: "QR" });
  });

  it("puede atenderla otro barbero; la comisión es del que atendió", async () => {
    const m = mundo({ acuerdo: null });
    const cobro = await m.cerrar.ejecutar(dueno, BARBERIA, "cita-1", { ...sinDescuento, barberoId: DIEGO });
    expect(cobro.comisionCentavos).toBe(0);
    expect(m.cobros[0]!.barberoId).toBe(DIEGO);
  });

  it("no cobra dos veces, ni lo cancelado, ni lo que aún no empieza", async () => {
    const m = mundo();
    await m.cerrar.ejecutar(dueno, BARBERIA, "cita-1", sinDescuento);
    await expect(m.cerrar.ejecutar(dueno, BARBERIA, "cita-1", sinDescuento)).rejects.toThrow(ErrorConflicto);
    await expect(mundo({ estado: "CANCELADA" }).cerrar.ejecutar(dueno, BARBERIA, "cita-1", sinDescuento)).rejects.toThrow(ErrorReglaNegocio);
    const futura = mundo();
    futura.cita.reprogramar(RangoTiempo.desdeDuracion(new Date("2026-12-19T15:00:00Z"), 30), new Date("2026-12-18T10:00:00Z"));
    await expect(futura.cerrar.ejecutar(dueno, BARBERIA, "cita-1", sinDescuento)).rejects.toThrow(ErrorReglaNegocio);
  });

  it("descontar exige el permiso de descuentos", async () => {
    const reglas = reglasPorDefecto();
    reglas.permisos.aplicarDescuento.CAJERO = false;
    const m = mundo({ reglas });
    const conDescuento = { ...sinDescuento, descuentoCentavos: 1000, descuentoPor: "dueno" as const };
    await expect(m.cerrar.ejecutar(cajero, BARBERIA, "cita-1", conDescuento)).rejects.toThrow(ErrorNoAutorizado);
    expect((await m.cerrar.ejecutar(dueno, BARBERIA, "cita-1", conDescuento)).cobradoCentavos).toBe(4000);
  });

  it("cada cita cobrada suma un sello", async () => {
    const m = mundo();
    await m.cerrar.ejecutar(dueno, BARBERIA, "cita-1", sinDescuento);
    expect(m.tarjeta.movimientos).toEqual(["visita:cita-1"]);
  });

  it("con el premio la cita sale gratis, el barbero cobra comisión sobre el precio normal y no suma sello", async () => {
    const reglas = reglasPorDefecto();
    reglas.permisos.aplicarDescuento.CAJERO = false;
    const m = mundo({ reglas, premioListo: true });
    const cobro = await m.cerrar.ejecutar(cajero, BARBERIA, "cita-1", { ...sinDescuento, usarPremio: true });
    expect(cobro).toMatchObject({ cobradoCentavos: 0, comisionCentavos: 2000, premioUsado: true });
    expect(m.cobros[0]).toMatchObject({ descuentoCentavos: 5000, descuentoPor: "dueno", baseComisionCentavos: 5000 });
    expect(m.tarjeta.movimientos).toEqual(["canje:cita-1"]);
  });

  it("no regala la cita si el premio no está listo", async () => {
    const m = mundo();
    await expect(m.cerrar.ejecutar(dueno, BARBERIA, "cita-1", { ...sinDescuento, usarPremio: true })).rejects.toThrow(ErrorReglaNegocio);
    expect(m.cobros).toHaveLength(0);
  });

  it("barbero por servicio sin excepción: cobra el % que tiene el servicio", async () => {
    const m = mundo({ porcentajeServicio: 30, acuerdo: { modalidad: "comisionServicio", sueldoCentavos: 0, porcentaje: 0, porcentajes: {} } });
    const cobro = await m.cerrar.ejecutar(dueno, BARBERIA, "cita-1", sinDescuento);
    expect(cobro).toMatchObject({ comisionCentavos: 1500, porcentajeComision: 30 });
  });

  it("con adelanto por QR: la comisión va sobre el total y en efectivo solo entra el resto", async () => {
    const m = mundo({ adelanto: 2500 });
    await m.caja.abrir(cajero, BARBERIA, 10000);
    const cobro = await m.cerrar.ejecutar(cajero, BARBERIA, "cita-1", sinDescuento);
    expect(cobro).toMatchObject({ cobradoCentavos: 5000, adelantoCentavos: 2500, comisionCentavos: 2000 });
    expect(cobro.restoTexto).toContain("25");
    const vista = await m.caja.ver(BARBERIA);
    expect(vista.caja).toMatchObject({ efectivoCentavos: 2500, qrCentavos: 2500, esperadoCentavos: 12500 });
    expect(vista.caja!.movimientos[0]!.detalle).toContain("adelanto QR");
  });

  it("el adelanto no pasa de lo cobrado si hubo un descuento grande", async () => {
    const m = mundo({ adelanto: 2500 });
    const cobro = await m.cerrar.ejecutar(cajero, BARBERIA, "cita-1", { ...sinDescuento, descuentoCentavos: 4000, descuentoPor: "dueno" });
    expect(cobro).toMatchObject({ cobradoCentavos: 1000, adelantoCentavos: 1000 });
  });

  it("rechaza un barbero que no es de la barbería", async () => {
    await expect(mundo().cerrar.ejecutar(dueno, BARBERIA, "cita-1", { ...sinDescuento, barberoId: "otro" })).rejects.toThrow(ErrorValidacion);
  });
});

describe("caja del día", () => {
  it("cuentas de la caja", () => {
    expect(efectivoEsperado({ inicialCentavos: 10000, efectivoCentavos: 5000, salidasCentavos: 3500 })).toBe(11500);
    expect(diferenciaAlContar(11500, 11000)).toBe(-500);
  });

  it("abre, cobra, saca un adelanto, cierra contando y avisa al dueño", async () => {
    const m = mundo();
    await m.caja.abrir(cajero, BARBERIA, 10000);
    await expect(m.caja.abrir(cajero, BARBERIA, 10000)).rejects.toThrow(ErrorConflicto);
    await m.cerrar.ejecutar(cajero, BARBERIA, "cita-1", sinDescuento);
    const conSalida = await m.caja.salida(cajero, BARBERIA, { motivo: "adelanto", barberoId: MATEO, montoCentavos: 5000, nota: null });
    expect(conSalida.caja).toMatchObject({ efectivoCentavos: 5000, salidasCentavos: 5000, esperadoCentavos: 10000 });
    expect(conSalida.caja!.movimientos.map((x) => x.titulo)).toContain("Adelanto a Diego");

    const cerrada = await m.caja.cerrar(cajero, BARBERIA, 9800);
    expect(cerrada.caja).toMatchObject({ abierta: false, esperadoCentavos: 10000, contadoCentavos: 9800, diferenciaCentavos: -200 });
    expect(m.avisos).toEqual(["caja-1"]);

    const reabierta = await m.caja.reabrir(dueno, BARBERIA);
    expect(reabierta.caja).toMatchObject({ abierta: true, contadoCentavos: null });
  });

  it("no saca más efectivo del que hay, ni un adelanto sin barbero, ni con la caja cerrada", async () => {
    const m = mundo();
    await expect(m.caja.salida(cajero, BARBERIA, { motivo: "insumos", barberoId: null, montoCentavos: 100, nota: null })).rejects.toThrow(/abre la caja/);
    await m.caja.abrir(cajero, BARBERIA, 5000);
    await expect(m.caja.salida(cajero, BARBERIA, { motivo: "insumos", barberoId: null, montoCentavos: 6000, nota: null })).rejects.toThrow(/tanto efectivo/);
    await expect(m.caja.salida(cajero, BARBERIA, { motivo: "adelanto", barberoId: null, montoCentavos: 100, nota: null })).rejects.toThrow(ErrorValidacion);
  });

  it("el aviso al dueño dice si cuadra, falta o sobra", () => {
    const base = {
      barberia: "La Mafia", zonaHoraria: "America/La_Paz", abiertaEn: new Date("2026-12-18T12:30:00Z"), cerradaEn: new Date("2026-12-19T00:12:00Z"),
      cerradaPor: "Ana", cobros: 3, efectivo: "Bs 100", qr: "Bs 50", salidas: "Bs 35", esperado: "Bs 165", contado: "Bs 160",
    };
    const texto = (m: { tipo: string; texto?: string }) => m.texto ?? "";
    expect(texto(cierreCaja({ ...base, diferenciaCentavos: -500, diferencia: "Bs 5" }))).toContain("Faltan Bs 5");
    expect(texto(cierreCaja({ ...base, diferenciaCentavos: 0, diferencia: "Bs 0" }))).toContain("✅ *Cuadra*");
    expect(texto(cierreCaja({ ...base, diferenciaCentavos: 0, diferencia: "Bs 0" }))).toContain("08:30 a 20:12 · Ana");
  });
});
