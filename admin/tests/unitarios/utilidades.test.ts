import { describe, expect, it } from "vitest";
import { describirAccion, resumirDetalles } from "../../src/core/utilidades/actividad";
import { entradaAPrecio, sugerirSlug } from "../../src/core/utilidades/barberia";
import { moverEnLista } from "../../src/core/utilidades/listas";
import { instanteALocal, localAInstante } from "../../src/core/utilidades/zona-horaria";

describe("zona horaria de la barbería", () => {
  it("La Paz es UTC−4, sin importar la zona del navegador", () => {
    expect(localAInstante("2026-12-20T09:00", "America/La_Paz")).toBe("2026-12-20T13:00:00.000Z");
    expect(instanteALocal("2026-12-20T13:00:00.000Z", "America/La_Paz")).toBe("2026-12-20T09:00");
  });
  it("respeta el horario de verano de otras zonas", () => {
    expect(localAInstante("2026-07-01T09:00", "America/New_York")).toBe("2026-07-01T13:00:00.000Z");
    expect(localAInstante("2026-12-01T09:00", "America/New_York")).toBe("2026-12-01T14:00:00.000Z");
  });
});

describe("formularios", () => {
  it("sugiere el enlace a partir del nombre", () => {
    expect(sugerirSlug("Barbería El Señor  & Cía.")).toBe("barberia-el-senor-cia");
  });
  it("precio en Bs con punto o coma", () => {
    expect(entradaAPrecio("45")).toBe(45);
    expect(entradaAPrecio("35,50")).toBe(35.5);
    expect(entradaAPrecio("35.555")).toBeNull();
    expect(entradaAPrecio("-3")).toBeNull();
    expect(entradaAPrecio("abc")).toBeNull();
  });
  it("mueve elementos sin salirse de la lista", () => {
    expect(moverEnLista(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moverEnLista(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
  });
});

describe("actividad", () => {
  it("traduce acciones y resume cambios", () => {
    expect(describirAccion("barbero.horario")).toBe("Cambió un horario");
    expect(describirAccion("algo.nuevo")).toBe("algo.nuevo");
    expect(resumirDetalles({ cambios: { activa: true, temaId: "nocturno", marca: {} } })).toBe("la activó · cambió tema, colores");
    expect(resumirDetalles({ tipo: "cuerpo", clave: "x" })).toBe("cuerpo entero");
    expect(resumirDetalles(null)).toBe("");
  });
});
