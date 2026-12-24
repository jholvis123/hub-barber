import { describe, expect, it, vi } from "vitest";
import type { Logger } from "pino";
import { NotificadorReservasCola } from "../../../src/infrastructure/mensajeria/notificador-reservas-cola.js";
import { TAREA_INVITAR_REDES } from "../../../src/application/compartido/mensajeria/tareas-reserva.js";

describe("invitación a las redes en la cola", () => {
  it("se encola unos segundos después de cada camino de confirmación", async () => {
    const encolar = vi.fn(async () => {});
    const ahora = new Date("2026-12-24T15:00:00Z");
    const n = new NotificadorReservasCola({ encolar, procesar: vi.fn() }, { error: vi.fn() } as unknown as Logger, () => ahora);
    const evento = { barberiaId: "b1", reservaId: "r1" };
    await n.reservaCreada(evento);
    await n.reservaConfirmada(evento);
    await n.adelantoVerificado(evento);
    const invitaciones = encolar.mock.calls.filter((c) => (c as unknown[])[0] === TAREA_INVITAR_REDES) as unknown as
      [string, object, { claveUnica: string; ejecutarEn: Date }][];
    expect(invitaciones.map(([, datos, o]) => [datos, o.claveUnica, o.ejecutarEn.getTime() - ahora.getTime()])).toEqual([
      [evento, "redes-creada-r1", 15_000], [evento, "redes-confirmada-r1", 15_000], [evento, "redes-pagada-r1", 15_000],
    ]);
  });

  it("no se invita al cancelar", async () => {
    const encolar = vi.fn(async () => {});
    const n = new NotificadorReservasCola({ encolar, procesar: vi.fn() }, { error: vi.fn() } as unknown as Logger);
    await n.reservaCanceladaPorCliente({ barberiaId: "b1", reservaId: "r1" });
    await n.reservaCanceladaPorBarberia({ barberiaId: "b1", reservaId: "r1" });
    expect(encolar.mock.calls.some((c) => (c as unknown[])[0] === TAREA_INVITAR_REDES)).toBe(false);
  });
});
