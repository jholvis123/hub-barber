import { describe, expect, it } from "vitest";
import { ErrorValidacion } from "../../../src/compartido/dominio/errores/error-dominio.js";
import {
  diaSemana,
  etiquetaHora,
  fechaLocal,
  instanteDesdeHoraLocal,
  minutoLocal,
  sumarDias,
} from "../../../src/compartido/dominio/objetos-valor/zona-horaria.js";

const LA_PAZ = "America/La_Paz";

describe("zona horaria", () => {
  it("convierte hora local de La Paz (UTC-4) a UTC", () => {
    expect(instanteDesdeHoraLocal("2026-12-03", 9 * 60, LA_PAZ).toISOString()).toBe("2026-12-03T13:00:00.000Z");
    expect(instanteDesdeHoraLocal("2026-12-03", 22 * 60, LA_PAZ).toISOString()).toBe("2026-12-04T02:00:00.000Z");
  });

  it("respeta el horario de verano en zonas que lo tienen", () => {
    const NY = "America/New_York";
    expect(instanteDesdeHoraLocal("2026-07-01", 9 * 60, NY).toISOString()).toBe("2026-07-01T13:00:00.000Z");
    expect(instanteDesdeHoraLocal("2026-01-15", 9 * 60, NY).toISOString()).toBe("2026-01-15T14:00:00.000Z");
  });

  it("obtiene fecha y minuto locales de un instante", () => {
    const instante = new Date("2026-12-04T02:30:00.000Z");
    expect(fechaLocal(instante, LA_PAZ)).toBe("2026-12-03");
    expect(minutoLocal(instante, LA_PAZ)).toBe(22 * 60 + 30);
  });

  it("calcula el día de la semana (jueves 3 de diciembre de 2026 = 4)", () => {
    expect(diaSemana("2026-12-03")).toBe(4);
    expect(diaSemana("2026-12-06")).toBe(0);
  });

  it("suma días cruzando meses y años", () => {
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(sumarDias("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("formatea etiquetas de hora", () => {
    expect(etiquetaHora(9 * 60 + 5)).toBe("09:05");
    expect(etiquetaHora(18 * 60 + 30)).toBe("18:30");
  });

  it("rechaza fechas y zonas inválidas", () => {
    expect(() => diaSemana("2026-02-30")).toThrow(ErrorValidacion);
    expect(() => diaSemana("03/12/2026")).toThrow(ErrorValidacion);
    expect(() => instanteDesdeHoraLocal("2026-12-03", 0, "Marte/Olympus")).toThrow(ErrorValidacion);
  });
});
