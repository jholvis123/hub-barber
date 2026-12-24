import { describe, expect, it } from "vitest";
import { resumirDia, situacionCita, type CitaDelDia, type CobroDelDia } from "../../../src/domain/caja/dia-caja.js";

const DIEGO = { id: "d", nombre: "Diego" };
const MATEO = { id: "m", nombre: "Mateo" };
const cobro = (c: Partial<CobroDelDia>): CobroDelDia => ({
  reservaId: "r", barbero: DIEGO, metodo: "EFECTIVO", cobradoCentavos: 3500, adelantoCentavos: 0, comisionCentavos: 1400, cajaId: "caja", ...c,
});
const cita = (c: Partial<CitaDelDia>): CitaDelDia => ({
  reservaId: "r", inicio: new Date(), estado: "CONFIRMADA", precioCentavos: 4000, cliente: "Luis", dePaso: false,
  servicio: "Corte", barbero: DIEGO, adelantoCentavos: 0, cobradoCentavos: null, ...c,
});

describe("caja del día", () => {
  it("cada cita dice si está cobrada, es un registro rápido, falta cobrarla, falta atenderla o no vino", () => {
    expect(situacionCita(cita({ estado: "COMPLETADA", cobradoCentavos: 4000 }))).toBe("cobrada");
    expect(situacionCita(cita({ estado: "COMPLETADA", cobradoCentavos: 3000, dePaso: true }))).toBe("rapida");
    expect(situacionCita(cita({ estado: "COMPLETADA" }))).toBe("por-cobrar");
    expect(situacionCita(cita({ estado: "PENDIENTE" }))).toBe("por-atender");
    expect(situacionCita(cita({ estado: "NO_ASISTIO" }))).toBe("no-vino");
  });

  it("suma lo cobrado con y sin caja, el QR con los adelantos usados, lo que falta y el detalle por barbero", () => {
    const r = resumirDia(
      [
        cobro({ cobradoCentavos: 3500, comisionCentavos: 2275 }),
        cobro({ metodo: "EFECTIVO", cobradoCentavos: 4000, adelantoCentavos: 1000, comisionCentavos: 1600, barbero: MATEO }),
        cobro({ metodo: "QR", cobradoCentavos: 3000, comisionCentavos: 1950, cajaId: null }),
      ],
      [
        cita({ estado: "COMPLETADA", cobradoCentavos: 3500 }),
        cita({ estado: "CONFIRMADA", precioCentavos: 4000, adelantoCentavos: 2000, barbero: MATEO }),
        cita({ estado: "COMPLETADA", precioCentavos: 3500 }),
        cita({ estado: "NO_ASISTIO", precioCentavos: 7000 }),
      ],
      5000,
    );
    expect(r).toMatchObject({
      servicios: 3, cobradoCentavos: 10500, efectivoCentavos: 6500, qrCentavos: 4000, adelantosRecibidosCentavos: 5000,
      // 4000 − 2000 de adelanto + 3500 atendida sin cobrar; la que no vino no cuenta.
      faltaCobrarCentavos: 5500,
      sinCaja: { cobros: 1, centavos: 3000 },
    });
    expect(r.porBarbero).toEqual([
      { barbero: DIEGO, atendidos: 2, pendientes: 1, cobradoCentavos: 6500, comisionCentavos: 4225 },
      { barbero: MATEO, atendidos: 1, pendientes: 1, cobradoCentavos: 4000, comisionCentavos: 1600 },
    ]);
  });
});
