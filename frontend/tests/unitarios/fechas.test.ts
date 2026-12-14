import { describe, expect, it } from "vitest";
import { agruparPorMomento, fechaLarga, hora12, hoyEnZona, proximosDias, sumarDias } from "../../src/core/utilidades/fechas/fechas";

const LA_PAZ = "America/La_Paz";

describe("fechas", () => {
  it("hoy se calcula en la zona de la barbería, no la del teléfono", () => {
    // 02:00 UTC del 15 = 22:00 del 14 en La Paz
    expect(hoyEnZona(LA_PAZ, new Date("2026-12-15T02:00:00Z"))).toBe("2026-12-14");
  });

  it("genera los próximos días con etiquetas en español", () => {
    const dias = proximosDias(LA_PAZ, 3, new Date("2026-12-03T15:00:00Z"));
    expect(dias.map((d) => d.fecha)).toEqual(["2026-12-03", "2026-12-04", "2026-12-05"]);
    expect(dias[0]).toMatchObject({ numero: 3, mes: "diciembre", esHoy: true });
    expect(dias[0]?.diaCorto).toMatch(/^jue/);
    expect(dias[1]?.esHoy).toBe(false);
  });

  it("formatea fecha larga y hora de 12 horas", () => {
    expect(fechaLarga("2026-12-03")).toBe("jueves 3 de diciembre");
    expect(hora12("09:00")).toBe("9:00 a. m.");
    expect(hora12("12:30")).toBe("12:30 p. m.");
    expect(hora12("00:15")).toBe("12:15 a. m.");
  });

  it("suma días cruzando año", () => {
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("agrupa horarios en mañana, tarde y noche", () => {
    const h = (hora: string) => ({ inicio: hora, fin: hora, hora, disponible: true });
    const grupos = agruparPorMomento([h("09:00"), h("11:30"), h("15:00"), h("18:00"), h("19:30")]);
    expect(grupos.map((g) => [g.momento, g.horarios.length])).toEqual([["Mañana", 2], ["Tarde", 1], ["Noche", 2]]);
  });
});
