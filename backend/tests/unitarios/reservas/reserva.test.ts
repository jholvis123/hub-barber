import { describe, expect, it } from "vitest";
import { ErrorReglaNegocio } from "../../../src/compartido/dominio/errores/error-dominio.js";
import { Dinero } from "../../../src/compartido/dominio/objetos-valor/dinero.js";
import { RangoTiempo } from "../../../src/compartido/dominio/objetos-valor/rango-tiempo.js";
import { Reserva } from "../../../src/modulos/reservas/dominio/entidades/reserva.js";

const INICIO = new Date("2026-12-03T14:30:00.000Z"); // 10:30 en La Paz
const ANTES = new Date("2026-12-02T12:00:00.000Z");
const DESPUES = new Date("2026-12-03T15:00:00.000Z");

function nuevaReserva(ahora = ANTES) {
  return Reserva.crear(
    {
      id: "r1",
      barberiaId: "b1",
      barberoId: "br1",
      clienteId: "c1",
      servicioId: "s1",
      horario: RangoTiempo.desdeDuracion(INICIO, 45),
      precio: Dinero.deUnidades(65),
    },
    ahora,
  );
}

describe("Reserva", () => {
  it("nace pendiente y ocupando agenda", () => {
    const r = nuevaReserva();
    expect(r.estado).toBe("PENDIENTE");
    expect(r.ocupaAgenda).toBe(true);
    expect(r.precio.centavos).toBe(6500);
  });

  it("no se puede crear en el pasado", () => {
    expect(() => nuevaReserva(DESPUES)).toThrow(ErrorReglaNegocio);
  });

  it("se confirma una sola vez (tocar el botón dos veces no falla)", () => {
    const r = nuevaReserva();
    r.confirmar(ANTES);
    r.confirmar(ANTES);
    expect(r.estado).toBe("CONFIRMADA");
    expect(r.confirmadaEn).toEqual(ANTES);
  });

  it("se cancela antes de empezar y libera la agenda", () => {
    const r = nuevaReserva();
    r.confirmar(ANTES);
    r.cancelar(ANTES);
    expect(r.estado).toBe("CANCELADA");
    expect(r.ocupaAgenda).toBe(false);
  });

  it("no se cancela una reserva que ya empezó", () => {
    const r = nuevaReserva();
    expect(() => r.cancelar(DESPUES)).toThrow(ErrorReglaNegocio);
  });

  it("no se confirma una reserva cancelada", () => {
    const r = nuevaReserva();
    r.cancelar(ANTES);
    expect(() => r.confirmar(ANTES)).toThrow(ErrorReglaNegocio);
  });

  it("se reprograma a un horario futuro", () => {
    const r = nuevaReserva();
    const nuevo = RangoTiempo.desdeDuracion(new Date("2026-12-04T14:30:00.000Z"), 45);
    r.reprogramar(nuevo, ANTES);
    expect(r.horario).toBe(nuevo);
    expect(() => r.reprogramar(RangoTiempo.desdeDuracion(ANTES, 45), DESPUES)).toThrow(ErrorReglaNegocio);
  });

  it("se completa o marca no-asistida si sigue vigente y ya empezó", () => {
    const pendiente = nuevaReserva();
    pendiente.completar(DESPUES);
    expect(pendiente.estado).toBe("COMPLETADA");
    expect(() => pendiente.marcarNoAsistio(DESPUES)).toThrow(ErrorReglaNegocio);

    const cancelada = nuevaReserva();
    cancelada.cancelar(ANTES);
    expect(() => cancelada.completar(DESPUES)).toThrow(ErrorReglaNegocio);

    const confirmada = nuevaReserva();
    confirmada.confirmar(ANTES);
    expect(() => confirmada.completar(ANTES)).toThrow(ErrorReglaNegocio);
    confirmada.completar(DESPUES);
    expect(confirmada.estado).toBe("COMPLETADA");
    expect(confirmada.ocupaAgenda).toBe(false);

    const ausente = nuevaReserva();
    ausente.confirmar(ANTES);
    ausente.marcarNoAsistio(DESPUES);
    expect(ausente.estado).toBe("NO_ASISTIO");
  });
});
