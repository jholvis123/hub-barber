import { describe, expect, it } from "vitest";
import { datosFaltantes, estadoHorario, horarioSemanal, leerFicha, listaPagos } from "../../../src/domain/guion-bot/ficha-bot.js";

const semana = { abre: "09:00", cierra: "20:00" };
const ficha = leerFicha({
  horario: { lunes: semana, martes: semana, miercoles: semana, jueves: semana, viernes: semana, sabado: semana, domingo: null },
  feriados: [{ fecha: "2026-12-25", nombre: "Navidad" }],
  pagos: { efectivo: true, qr: true, tarjeta: false, transferencia: true },
  toleranciaMin: 10,
});
const zona = "America/La_Paz";

describe("ficha del bot", () => {
  it("lee solo lo válido", () => {
    const f = leerFicha({ horario: { lunes: { abre: "25:00", cierra: "10:00" } }, toleranciaMin: -3, redes: { instagram: "  " }, basura: 1 });
    expect(f.horario).toBeNull();
    expect(f.toleranciaMin).toBeNull();
    expect(f.redes.instagram).toBeNull();
    expect(leerFicha(null).pagos).toBeNull();
  });

  it("agrupa el horario semanal", () => {
    expect(horarioSemanal(ficha)).toEqual(["Lunes a sábado: 09:00 a 20:00", "Domingo: cerrado"]);
  });

  it("sabe si está abierto y cuándo vuelve a abrir", () => {
    // martes 22-12-2026 15:00 en La Paz (UTC-4)
    const abierto = estadoHorario(ficha, new Date("2026-12-22T19:00:00Z"), zona);
    expect(abierto.abiertoAhora).toBe(true);
    expect(abierto.cierraEnMin).toBe(300);
    // sábado 26 a las 21:00 -> el domingo cierra, vuelve el lunes 28
    const noche = estadoHorario(ficha, new Date("2026-12-27T01:00:00Z"), zona);
    expect(noche.abiertoAhora).toBe(false);
    expect(noche.proxima).toMatchObject({ fecha: "2026-12-28", abre: "09:00", esManana: false });
    // Navidad es feriado
    const navidad = estadoHorario(ficha, new Date("2026-12-25T15:00:00Z"), zona);
    expect(navidad).toMatchObject({ abiertoAhora: false, feriadoHoy: "Navidad" });
    expect(navidad.proxima).toMatchObject({ fecha: "2026-12-26", esManana: true });
  });

  it("dice qué falta para activar el bot", () => {
    expect(datosFaltantes(ficha, "Av. Arce 123").obligatorios).toEqual([]);
    expect(datosFaltantes(leerFicha({}), null).obligatorios).toEqual(["horario", "direccion", "pagos"]);
    expect(listaPagos(ficha.pagos!)).toEqual(["QR", "efectivo", "transferencia"]);
  });
});
