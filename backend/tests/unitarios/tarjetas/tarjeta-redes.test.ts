import { describe, expect, it } from "vitest";
import { construirTarjetaRedes, RenderizadorTarjetaRedesSatori } from "../../../src/infrastructure/tarjetas/tarjeta-redes.js";

const textos = (nodo: unknown): string[] => {
  if (typeof nodo === "string") return [nodo];
  const hijos = (nodo as { props?: { children?: unknown[] } }).props?.children ?? [];
  return hijos.flatMap(textos);
};

describe("tarjeta «Síguenos en redes»", () => {
  it("lleva el nombre de la barbería y una columna por red", () => {
    const nodo = construirTarjetaRedes({ nombreBarberia: "Filo Barber Club", colorPrimario: null, redes: ["instagram", "tiktok", "facebook"] });
    expect(textos(nodo)).toEqual(expect.arrayContaining(["SÍGUENOS EN REDES", "FILO BARBER CLUB", "Instagram", "TikTok", "Facebook"]));
    const dos = construirTarjetaRedes({ nombreBarberia: "La Esquina", colorPrimario: "#2BB673", redes: ["tiktok", "facebook"] });
    expect(textos(dos)).not.toContain("Instagram");
    expect(JSON.stringify(dos)).toContain("#2BB673");
  });

  it("un color de marca inválido usa el naranja de la plantilla", () => {
    const nodo = construirTarjetaRedes({ nombreBarberia: "X Barber", colorPrimario: "rojo", redes: ["instagram"] });
    expect(JSON.stringify(nodo)).toContain("#FF6A13");
  });

  it("dibuja un PNG", async () => {
    const png = await new RenderizadorTarjetaRedesSatori()
      .renderizarRedes({ nombreBarberia: "Filo Barber Club", colorPrimario: null, redes: ["instagram", "tiktok", "facebook"] });
    expect([...png.slice(0, 4)]).toEqual([137, 80, 78, 71]);
  }, 20_000);
});
