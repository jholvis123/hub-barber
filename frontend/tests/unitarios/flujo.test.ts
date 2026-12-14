import { beforeEach, describe, expect, it } from "vitest";
import { useAlmacenReserva } from "../../src/core/reserva/estado/almacen-reserva";
import { calcularPasos } from "../../src/core/reserva/flujo/flujo";

describe("calcularPasos", () => {
  it("con servicio", () => {
    expect(calcularPasos(["barbero", "servicio", "hora"])).toEqual(["barbero", "servicio", "hora", "datos", "confirmado"]);
  });
  it("sin servicio: barbero y hora siempre están", () => {
    expect(calcularPasos(["barbero", "hora"])).toEqual(["barbero", "hora", "datos", "confirmado"]);
    expect(calcularPasos([])).toEqual(["barbero", "hora", "datos", "confirmado"]);
  });
});

describe("almacén de reserva", () => {
  const a = () => useAlmacenReserva.getState();
  beforeEach(() => a().iniciar(calcularPasos(["barbero", "servicio", "hora"])));

  it("avanza y retrocede sin salirse de los límites, recordando la dirección", () => {
    a().retroceder();
    expect(a().indice).toBe(0);
    a().avanzar();
    a().avanzar();
    expect([a().indice, a().direccion]).toEqual([2, 1]);
    a().retroceder();
    expect([a().indice, a().direccion]).toEqual([1, -1]);
  });

  it("cambiar de fecha o servicio borra el horario elegido", () => {
    const h = { inicio: "x", fin: "y", hora: "09:00", disponible: true };
    a().elegirHorario(h);
    a().elegirFecha("2026-12-15");
    expect(a().horario).toBeNull();
    a().elegirHorario(h);
    a().elegirServicio("s2");
    expect(a().horario).toBeNull();
  });

  it("cambiar de barbero borra horario y aplica el servicio indicado", () => {
    a().elegirBarbero("b1", "s1");
    a().elegirHorario({ inicio: "x", fin: "y", hora: "09:00", disponible: true });
    a().elegirBarbero("b2", null);
    expect([a().barberoId, a().servicioId, a().horario]).toEqual(["b2", null, null]);
  });

  it("finalizar lleva al paso confirmado", () => {
    a().finalizar({ id: "r1" } as never);
    expect(a().pasos[a().indice]).toBe("confirmado");
  });
});
