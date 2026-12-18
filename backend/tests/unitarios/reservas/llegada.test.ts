import { describe, expect, it } from "vitest";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../src/compartido/reglas/error-dominio.js";
import { AvisarLlegada } from "../../../src/modulos/reservas/casos/avisar-llegada.js";
import type { LlegadaLeida } from "../../../src/modulos/reservas/contratos/repositorio-llegadas.js";
import type { EstadoLlegada } from "../../../src/modulos/reservas/reglas/llegada.js";
import { aEstadoLlegada } from "../../../src/modulos/reservas/reglas/llegada.js";

function armar(inicial: LlegadaLeida | null) {
  const guardados: { llegada: EstadoLlegada; en: Date }[] = [];
  const ahora = new Date("2026-12-18T15:00:00Z");
  const caso = new AvisarLlegada(
    {
      leer: async () => inicial,
      guardar: async (_id, llegada, en) => void guardados.push({ llegada, en }),
    },
    { ahora: () => ahora },
  );
  return { caso, guardados, ahora };
}

describe("avisar llegada", () => {
  it("guarda 'en camino' con la hora", async () => {
    const { caso, guardados, ahora } = armar({ estado: "CONFIRMADA", llegada: null });
    expect(await caso.ejecutar("b", "r", "en_camino")).toEqual({ llegada: "en_camino" });
    expect(guardados).toEqual([{ llegada: "en_camino", en: ahora }]);
  });

  it("'ya llegué' no vuelve a 'en camino' y no guarda dos veces", async () => {
    const { caso, guardados } = armar({ estado: "PENDIENTE", llegada: "llego" });
    expect(await caso.ejecutar("b", "r", "en_camino")).toEqual({ llegada: "llego" });
    expect(await caso.ejecutar("b", "r", "llego")).toEqual({ llegada: "llego" });
    expect(guardados).toEqual([]);
  });

  it.each(["CANCELADA", "COMPLETADA", "NO_ASISTIO"] as const)("rechaza citas %s", async (estado) => {
    const { caso } = armar({ estado, llegada: null });
    await expect(caso.ejecutar("b", "r", "llego")).rejects.toThrow(ErrorValidacion);
  });

  it("la reserva debe existir", async () => {
    await expect(armar(null).caso.ejecutar("b", "r", "llego")).rejects.toThrow(ErrorNoEncontrado);
  });

  it("valores guardados desconocidos se leen como null", () => {
    expect(aEstadoLlegada("otro")).toBeNull();
    expect(aEstadoLlegada(null)).toBeNull();
    expect(aEstadoLlegada("llego")).toBe("llego");
  });
});
