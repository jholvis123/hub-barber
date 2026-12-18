import { describe, expect, it } from "vitest";
import { acentoDePanel, colorVisibleSobre, contraste, FONDO_PANEL_MARCA, textoSobre } from "../../src/core/utilidades/color";

describe("color de marca en el panel", () => {
  it("un naranja ya se ve sobre el fondo oscuro y lleva texto oscuro", () => {
    expect(acentoDePanel("#FF7A21")).toEqual({ acento: "#FF7A21", sobreAcento: "#140A02" });
  });

  it("un azul oscuro se aclara lo justo para distinguirse, y lleva texto blanco", () => {
    const { acento, sobreAcento } = acentoDePanel("#0347A0");
    expect(contraste(acento, FONDO_PANEL_MARCA)).toBeGreaterThanOrEqual(3);
    expect(acento).not.toBe("#FFFFFF");
    expect(sobreAcento).toBe("#FFFFFF");
  });

  it("sin color usa el acento de la web y un negro se vuelve visible", () => {
    expect(acentoDePanel(null).acento).toBe("#FF6A13");
    expect(contraste(colorVisibleSobre("#1C1917"), FONDO_PANEL_MARCA)).toBeGreaterThanOrEqual(3);
  });

  it("elige el texto que más contrasta", () => {
    expect(textoSobre("#FFFFFF")).toBe("#140A02");
    expect(textoSobre("#111111")).toBe("#FFFFFF");
  });
});
