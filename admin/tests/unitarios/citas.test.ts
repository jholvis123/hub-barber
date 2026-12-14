import { describe, expect, it } from "vitest";
import { accionesPosibles, enlaceWhatsapp, sumarDias } from "../../src/core/utilidades/citas";

const AHORA = new Date("2026-12-14T15:00:00Z");

describe("acciones de una cita", () => {
  it("antes de empezar: confirmar o cancelar; después: vino o no vino", () => {
    expect(accionesPosibles({ estado: "PENDIENTE", inicio: "2026-12-14T16:00:00Z" }, AHORA)).toEqual(["confirmar", "cancelar"]);
    expect(accionesPosibles({ estado: "CONFIRMADA", inicio: "2026-12-14T16:00:00Z" }, AHORA)).toEqual(["cancelar"]);
    expect(accionesPosibles({ estado: "PENDIENTE", inicio: "2026-12-14T14:00:00Z" }, AHORA)).toEqual(["completar", "no-asistio"]);
  });
  it("una cita cerrada no tiene acciones", () => {
    for (const estado of ["CANCELADA", "COMPLETADA", "NO_ASISTIO"] as const) {
      expect(accionesPosibles({ estado, inicio: "2026-12-14T14:00:00Z" }, AHORA)).toEqual([]);
    }
  });
});

describe("fechas y enlaces", () => {
  it("suma días cruzando meses y años", () => {
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(sumarDias("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("arma el enlace de WhatsApp solo con dígitos", () => {
    expect(enlaceWhatsapp("+591 7123-4567")).toBe("https://wa.me/59171234567");
  });
});
