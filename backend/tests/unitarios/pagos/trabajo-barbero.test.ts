import { describe, expect, it } from "vitest";
import { resumirTrabajo, type ServicioHecho } from "../../../src/domain/pagos/trabajo-barbero.js";

const hecho = (p: Partial<ServicioHecho>): ServicioHecho => ({
  cobroId: "c", inicio: new Date("2027-01-01T14:00:00Z"), servicio: "Corte", cliente: "Juan", rapida: false, metodo: "EFECTIVO",
  precioCentavos: 3000, descuentoCentavos: 0, cobradoCentavos: 3000, adelantoCentavos: 0, porcentajeComision: 40, comisionCentavos: 1200,
  comisionPerdidaCentavos: 0, ...p,
});

describe("resumen del trabajo del barbero", () => {
  it("suma lo que le toca, separa efectivo y QR, y agrupa por servicio de más a menos ganado", () => {
    const r = resumirTrabajo([
      hecho({ cobroId: "1" }),
      hecho({ cobroId: "2", rapida: true, cliente: null }),
      hecho({ cobroId: "3", servicio: "Corte y barba", cobradoCentavos: 5000, adelantoCentavos: 2000, comisionCentavos: 2000 }),
      hecho({ cobroId: "4", servicio: "Bigote", metodo: "QR", cobradoCentavos: 1500, comisionCentavos: 600 }),
    ], [{ reservaId: "r", inicio: new Date(), servicio: "Corte", cliente: "Ana", precioCentavos: 3000 }], 2);
    expect(r).toMatchObject({ servicios: 4, comisionCentavos: 5000, cobradoCentavos: 12500, efectivoCentavos: 9000, qrCentavos: 3500,
      conCita: 3, rapidas: 1, noVinieron: 2, porAtender: 1 });
    expect(r.porServicio.map((g) => [g.servicio, g.cantidad, g.rapidas, g.comisionCentavos])).toEqual([
      ["Corte", 2, 1, 2400], ["Corte y barba", 1, 0, 2000], ["Bigote", 1, 0, 600],
    ]);
  });

  it("descuenta la comisión perdida por una devolución que fue su falla", () => {
    const r = resumirTrabajo([hecho({ comisionPerdidaCentavos: 1200 })], [], 0);
    expect(r.comisionCentavos).toBe(0);
    expect(r.porServicio[0]!.comisionCentavos).toBe(0);
  });

  it("sin servicios todo queda en cero", () => {
    expect(resumirTrabajo([], [], 0)).toMatchObject({ servicios: 0, comisionCentavos: 0, porServicio: [] });
  });
});
