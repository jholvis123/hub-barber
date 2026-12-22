import { describe, expect, it } from "vitest";
import { limpiarDireccion } from "../../src/paginas/barberia/TarjetaUbicacion";

describe("dirección sugerida por el pin", () => {
  it("quita el país y el código corto del punto", () => {
    expect(limpiarDireccion("Av. Heroínas 123, Cochabamba, Bolivia")).toBe("Av. Heroínas 123, Cochabamba");
    expect(limpiarDireccion("8M2X+9F, Cochabamba, Bolivia")).toBe("Cochabamba");
    expect(limpiarDireccion("C. Sucre E-0345, Cochabamba")).toBe("C. Sucre E-0345, Cochabamba");
  });

  it("no pasa de 160 letras", () => {
    expect(limpiarDireccion("a".repeat(300))).toHaveLength(160);
  });
});
