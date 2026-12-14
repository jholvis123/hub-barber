import { describe, expect, it } from "vitest";
import { ErrorValidacion } from "../../../src/compartido/dominio/errores/error-dominio.js";
import { Dinero } from "../../../src/compartido/dominio/objetos-valor/dinero.js";

describe("Dinero", () => {
  it("convierte unidades a centavos sin errores de redondeo", () => {
    expect(Dinero.deUnidades(45.5).centavos).toBe(4550);
    expect(Dinero.deUnidades(0.1 + 0.2).centavos).toBe(30);
  });

  it("usa BOB por defecto", () => {
    expect(Dinero.deCentavos(100).moneda).toBe("BOB");
  });

  it("rechaza montos negativos o con fracción de centavo", () => {
    expect(() => Dinero.deCentavos(-1)).toThrow(ErrorValidacion);
    expect(() => Dinero.deCentavos(10.5)).toThrow(ErrorValidacion);
  });

  it("suma montos de la misma moneda y rechaza monedas distintas", () => {
    expect(Dinero.deCentavos(4500).sumar(Dinero.deCentavos(1000)).centavos).toBe(5500);
    expect(() => Dinero.deCentavos(1, "BOB").sumar(Dinero.deCentavos(1, "USD"))).toThrow(ErrorValidacion);
  });

  it("formatea en bolivianos, sin decimales si el monto es redondo", () => {
    expect(Dinero.deUnidades(45).formatear()).toMatch(/^Bs\s?45$/);
    expect(Dinero.deUnidades(45.5).formatear()).toMatch(/^Bs\s?45,50$/);
  });
});
