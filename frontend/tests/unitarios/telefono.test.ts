import { describe, expect, it } from "vitest";
import { errorTelefono, formatearTelefono } from "../../src/core/utilidades/telefono/telefono";

describe("errorTelefono", () => {
  it.each(["71234567", "7123 4567", "61234567", "+591 71234567", "59171234567"])("acepta %s", (t) => {
    expect(errorTelefono(t)).toBeNull();
  });
  it.each([
    ["", "Escribe tu número de WhatsApp"],
    ["7123456", "Debe tener 8 dígitos"],
    ["81234567", "Debe empezar con 6 o 7"],
    ["7123abcd", "Solo números"],
  ])("rechaza %s", (t, mensaje) => {
    expect(errorTelefono(t)).toBe(mensaje);
  });

  it("muestra el número verificado de forma legible", () => {
    expect(formatearTelefono("+59171234567")).toBe("+591 7123 4567");
    expect(formatearTelefono("+5491122334455")).toBe("+5491122334455");
  });
});
