import { describe, expect, it } from "vitest";
import { colorHex, conAlfa, textoSobre } from "../../../src/modulos/tarjetas/dominio/objetos-valor/color.js";

describe("colores de marca", () => {
  it("acepta solo hex de 6 dígitos", () => {
    expect(colorHex(" #ff6a13 ")).toBe("#FF6A13");
    expect(colorHex("rojo")).toBeNull();
    expect(colorHex("#FFF")).toBeNull();
    expect(colorHex("url(javascript:x)")).toBeNull();
    expect(colorHex(null)).toBeNull();
  });
  it("convierte a rgba para degradados", () => {
    expect(conAlfa("#FF6A13", 0.5)).toBe("rgba(255, 106, 19, 0.5)");
  });
  it("elige texto legible sobre el color", () => {
    expect(textoSobre("#FFD400")).toBe("#111111");
    expect(textoSobre("#1F2937")).toBe("#FFFFFF");
  });
});
