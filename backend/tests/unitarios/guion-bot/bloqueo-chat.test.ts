import { describe, expect, it } from "vitest";
import { idBotonBloqueo, leerBloqueo, leerBotonBloqueo, leerPedidoEquipo } from "../../../src/domain/guion-bot/bloqueo-chat.js";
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

describe("consultas de citas del equipo", () => {
  const pedido = (texto: string) => leerPedidoEquipo(normalizarFrase(texto), "2026-12-22", 2);
  it.each(["Mis citas", "¿Qué citas tengo?", "Mis citas de hoy, mañana y pasado mañana"])("agrupa tres días: %s", (texto) => {
    expect(pedido(texto)).toEqual({ tipo: "citas-varios-dias", fechas: ["2026-12-22", "2026-12-23", "2026-12-24"] });
  });
  it.each([
    ["Y las de mañana", "2026-12-23"],
    ["Y las de pasado", "2026-12-24"],
    ["Mis citas de mañana pasado", "2026-12-24"],
    ["Mis citas de pasado mañana, no las de mañana", "2026-12-24"],
  ])("entiende la fecha de %s", (texto, fecha) => {
    expect(pedido(texto)).toEqual({ tipo: "citas", fecha });
  });
  it("entiende dos días en una sola pregunta", () => {
    expect(pedido("Y las de mañana y pasado")).toEqual({ tipo: "citas-varios-dias", fechas: ["2026-12-23", "2026-12-24"] });
  });
});
