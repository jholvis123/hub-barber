import { describe, expect, it } from "vitest";
import { idBotonBloqueo, leerBloqueo, leerBotonBloqueo } from "../../../src/domain/guion-bot/bloqueo-chat.js";
import { normalizarFrase } from "../../../src/domain/guion-bot/guion.js";

const tramo = { abre: "09:00", cierra: "20:00" };
const leer = (t: string) => leerBloqueo(normalizarFrase(t), tramo);

describe("bloquear horario desde WhatsApp", () => {
  it("entiende rangos y partes del día", () => {
    expect(leer("bloquea mi tarde")).toEqual({ desde: "14:00", hasta: "20:00" });
    expect(leer("bloquea mi mañana")).toEqual({ desde: "09:00", hasta: "13:00" });
    expect(leer("Bloquea de 14 a 17:30")).toEqual({ desde: "14:00", hasta: "17:30" });
    expect(leer("cierra mi agenda hoy")).toEqual({ desde: "09:00", hasta: "20:00" });
    expect(leer("bloquea de 18 a 10")).toBe("no_entendi");
    expect(leer("bloquea porfa")).toBe("no_entendi");
    expect(leer("hola")).toBeNull();
  });

  it("el botón lleva la fecha y el rango", () => {
    const id = idBotonBloqueo("2026-12-22", { desde: "14:00", hasta: "17:30" });
    expect(id).toBe("eq-bloquear:2026-12-22:1400-1730");
    expect(leerBotonBloqueo(id)).toEqual({ fecha: "2026-12-22", rango: { desde: "14:00", hasta: "17:30" } });
    expect(leerBotonBloqueo("eq-bloquear:2026-12-22:1730-1400")).toBeNull();
  });
});
