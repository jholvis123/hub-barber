import { describe, expect, it } from "vitest";
import { ErrorValidacion } from "../../../src/compartido/dominio/errores/error-dominio.js";
import { Telefono } from "../../../src/compartido/dominio/objetos-valor/telefono.js";

describe("Telefono (Bolivia por defecto)", () => {
  it.each([
    ["71234567", "+59171234567"],
    ["7123 4567", "+59171234567"],
    ["+591 712-34567", "+59171234567"],
    ["59171234567", "+59171234567"], // así lo envía WhatsApp
    ["0059171234567", "+59171234567"],
    ["(+591) 61234567", "+59161234567"],
  ])("normaliza %s -> %s", (entrada, esperado) => {
    expect(Telefono.crear(entrada).valor).toBe(esperado);
  });

  it.each(["12345", "7123456", "712345678", "+5917123456", "abc", ""])("rechaza %s", (entrada) => {
    expect(() => Telefono.crear(entrada)).toThrow(ErrorValidacion);
  });

  it("acepta números de otros países en formato internacional", () => {
    expect(Telefono.crear("+57 300 123 4567").valor).toBe("+573001234567");
  });

  it("entrega el formato de la API de WhatsApp (sin +)", () => {
    expect(Telefono.crear("71234567").paraWhatsapp()).toBe("59171234567");
  });
});
