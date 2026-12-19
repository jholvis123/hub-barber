import { describe, expect, it } from "vitest";
import { AdministrarReglas } from "../../../src/application/barberias/casos/administrar-reglas.js";
import { AdministrarAgenda } from "../../../src/application/reservas/casos/administrar-agenda.js";
import { ErrorNoAutorizado, ErrorNoEncontrado, ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";
import { leerReglas, puede, reglasPorDefecto, validarReglas } from "../../../src/domain/barberias/reglas-barberia.js";

const BARBERIA = "11111111-1111-4111-8111-111111111111";

function repositorio(inicial: unknown = {}) {
  const guardadas = new Map<string, unknown>([[BARBERIA, inicial]]);
  return {
    guardadas,
    leer: async (id: string) => guardadas.get(id),
    guardar: async (id: string, reglas: unknown) => void guardadas.set(id, reglas),
  };
}
const auditoria = { registrar: async () => {} };
const actor = { administradorId: "a", ip: null, rol: "SUPERADMIN" as const };

describe("reglas de la barbería", () => {
  it("sin nada guardado rigen los valores por defecto", () => {
    expect(leerReglas({})).toEqual(reglasPorDefecto());
    expect(leerReglas(null)).toEqual(reglasPorDefecto());
  });

  it("lo guardado a medias se completa y lo inválido se ignora", () => {
    const reglas = leerReglas({
      pagos: { periodo: "semanal", baseComision: "inventada", modalidades: { mixta: true } },
      permisos: { cerrarCita: { CAJERO: false } },
      fidelidad: { sellosMeta: 40, premio: "  Barba gratis " },
    });
    expect(reglas.pagos.periodo).toBe("semanal");
    expect(reglas.pagos.baseComision).toBe("cobrado");
    expect(reglas.pagos.modalidades).toEqual({ sueldo: true, comisionFija: true, comisionServicio: true, mixta: true });
    expect(reglas.permisos.cerrarCita).toEqual({ DUENO: true, CAJERO: false, BARBERO: true });
    expect(reglas.fidelidad.sellosMeta).toBe(6);
    expect(reglas.fidelidad.premio).toBe("Barba gratis");
  });

  it("exige al menos una forma de pago y una meta de sellos válida", () => {
    const base = reglasPorDefecto();
    const sinPagos = { ...base, pagos: { ...base.pagos, modalidades: { sueldo: false, comisionFija: false, comisionServicio: false, mixta: false } } };
    expect(() => validarReglas(sinPagos)).toThrow(ErrorValidacion);
    expect(() => validarReglas({ ...base, fidelidad: { ...base.fidelidad, sellosMeta: 2 } })).toThrow(ErrorValidacion);
  });

  it("el superadmin siempre puede; los demás según la tabla", () => {
    const reglas = reglasPorDefecto();
    expect(puede(reglas, "SUPERADMIN", "cambiarAcuerdos")).toBe(true);
    expect(puede(reglas, "CAJERO", "cambiarAcuerdos")).toBe(false);
    expect(puede(reglas, "CAJERO", "cerrarCita")).toBe(true);
  });
});

describe("AdministrarReglas", () => {
  it("guarda reglas validadas y las devuelve completas", async () => {
    const repo = repositorio();
    const caso = new AdministrarReglas({ repositorio: repo, auditoria });
    const nuevas = reglasPorDefecto();
    nuevas.pagos.periodo = "quincenal";
    await caso.guardar(actor, BARBERIA, nuevas);
    expect((await caso.obtener(BARBERIA)).pagos.periodo).toBe("quincenal");
  });

  it("una barbería que no existe da 404", async () => {
    const caso = new AdministrarReglas({ repositorio: repositorio(), auditoria });
    await expect(caso.obtener("otra")).rejects.toBeInstanceOf(ErrorNoEncontrado);
  });

  it("la agenda no deja cerrar citas a un rol sin permiso", async () => {
    const reglas = reglasPorDefecto();
    reglas.permisos.cerrarCita.CAJERO = false;
    const permisos = new AdministrarReglas({ repositorio: repositorio(reglas), auditoria });
    const agenda = new AdministrarAgenda({
      consultas: {} as never,
      reservas: { buscarPorId: async () => null } as never,
      auditoria,
      notificador: { reservaCanceladaPorBarberia: async () => {}, reservaConfirmada: async () => {} },
      reloj: { ahora: () => new Date() },
      permisos,
    });
    const cajero = { administradorId: "c", ip: null, rol: "CAJERO" as const };
    await expect(agenda.cambiarEstado(cajero, BARBERIA, "r", "completar")).rejects.toBeInstanceOf(ErrorNoAutorizado);
    // Con permiso llega a buscar la cita (que aquí no existe).
    const dueno = { ...cajero, rol: "DUENO" as const };
    await expect(agenda.cambiarEstado(dueno, BARBERIA, "r", "completar")).rejects.toBeInstanceOf(ErrorNoEncontrado);
  });
});
