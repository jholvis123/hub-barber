import { describe, expect, it } from "vitest";
import { esFechaAgenda, fechasDeSemana, intervaloLocal, repartirBloques } from "../../src/core/utilidades/calendario-agenda";

describe("calendario de citas", () => {
  it("muestra de domingo a sábado aunque la semana cruce de año", () => {
    expect(fechasDeSemana("2027-01-01")).toEqual([
      "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02",
    ]);
    expect(esFechaAgenda("2026-02-30")).toBe(false);
    expect(esFechaAgenda("2028-02-29")).toBe(true);
  });

  it("coloca la cita en la fecha de la barbería y recorta el bloque a medianoche", () => {
    expect(intervaloLocal({
      inicio: "2026-12-18T03:45:00Z", fin: "2026-12-18T04:20:00Z",
    }, "America/La_Paz")).toEqual({
      fecha: "2026-12-17", desde: 1425, hasta: 1440, horaInicio: "23:45", horaFin: "00:20",
    });
  });

  it("da carriles distintos a las citas simultáneas y reutiliza los que se liberan", () => {
    const citas = [{ desde: 540, hasta: 600 }, { desde: 550, hasta: 570 }, { desde: 570, hasta: 590 }, { desde: 600, hasta: 630 }];
    expect(repartirBloques(citas, 17).map(({ carril, carriles }) => [carril, carriles])).toEqual([
      [0, 2], [1, 2], [1, 2], [0, 1],
    ]);
  });

  it("mantiene clicables las citas cortas sin cubrir la que sigue", () => {
    const citas = [{ desde: 540, hasta: 545 }, { desde: 545, hasta: 550 }];
    expect(repartirBloques(citas, 17).map(({ carril }) => carril)).toEqual([0, 1]);
  });
});
