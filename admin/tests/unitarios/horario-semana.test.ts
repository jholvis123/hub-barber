import { describe, expect, it } from "vitest";
import { aFranjas, aSemana, erroresDelDia, horasSemanales, semanaValida } from "../../src/core/utilidades/horario-semana";
import { horaAMinutos, minutosAHora } from "../../src/core/utilidades/horas";

describe("horas", () => {
  it("convierte en ambos sentidos, con 24:00 como fin del día", () => {
    expect(minutosAHora(540)).toBe("09:00");
    expect(minutosAHora(1440)).toBe("24:00");
    expect(horaAMinutos("9:05")).toBe(545);
    expect(horaAMinutos("24:00")).toBe(1440);
    expect(horaAMinutos("24:30")).toBeNull();
    expect(horaAMinutos("12:60")).toBeNull();
    expect(horaAMinutos("")).toBeNull();
  });
});

describe("semana del editor de horario", () => {
  const franjas = [
    { diaSemana: 1, inicioMin: 900, finMin: 1200 },
    { diaSemana: 1, inicioMin: 540, finMin: 780 },
    { diaSemana: 6, inicioMin: 600, finMin: 840 },
  ];

  it("ida y vuelta sin perder nada; ordena las franjas del día", () => {
    const semana = aSemana(franjas);
    expect(semana[1]).toEqual([{ inicio: "09:00", fin: "13:00" }, { inicio: "15:00", fin: "20:00" }]);
    expect(semana[0]).toEqual([]);
    expect(aFranjas(semana)).toEqual(expect.arrayContaining(franjas));
    expect(aFranjas(semana)).toHaveLength(3);
    expect(horasSemanales(semana)).toBe(4 + 5 + 4);
  });

  it("marca la franja con el problema", () => {
    expect(erroresDelDia([{ inicio: "09:00", fin: "13:00" }, { inicio: "12:00", fin: "16:00" }])).toEqual(["Se cruza con otra franja", "Se cruza con otra franja"]);
    expect(erroresDelDia([{ inicio: "13:00", fin: "09:00" }])).toEqual(["La salida debe ser después de la entrada"]);
    expect(erroresDelDia([{ inicio: "09:03", fin: "13:00" }])).toEqual(["Usa minutos múltiplos de 5"]);
    expect(erroresDelDia([{ inicio: "", fin: "13:00" }])).toEqual(["Hora incompleta"]);
    expect(erroresDelDia([{ inicio: "09:00", fin: "13:00" }, { inicio: "13:00", fin: "18:00" }])).toEqual([null, null]);
  });

  it("una semana con un error no es válida", () => {
    const semana = aSemana(franjas);
    expect(semanaValida(semana)).toBe(true);
    semana[3] = [{ inicio: "18:00", fin: "10:00" }];
    expect(semanaValida(semana)).toBe(false);
  });
});
