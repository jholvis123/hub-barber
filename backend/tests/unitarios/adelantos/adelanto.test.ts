import { describe, expect, it } from "vitest";
import {
  ajustesAdelantoPorDefecto, debeAvisarVencimiento, exigeAdelanto, idBotonAdelanto, leerBotonAdelanto, montoAdelanto,
  qrVigente, validarAjustesAdelanto, venceQr, type CuentaCobro,
} from "../../../src/domain/adelantos/adelanto.js";
import { ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";

const HOY = new Date("2027-02-01T12:00:00.000Z");
const DIA = 86_400_000;

function cuenta(cambios: Partial<CuentaCobro> = {}): CuentaCobro {
  return {
    barberiaId: "b1",
    ajustes: { activo: true, porcentaje: 50, minutosPlazo: 30 },
    qr: { clave: "qr.webp", subidoEn: HOY, venceEn: venceQr(HOY) },
    avisoVencimientoEn: null,
    ...cambios,
  };
}

describe("adelanto con QR", () => {
  it("viene apagado, al 50 % y con 30 minutos", () => {
    expect(ajustesAdelantoPorDefecto()).toEqual({ activo: false, porcentaje: 50, minutosPlazo: 30 });
  });

  it("rechaza porcentajes y plazos fuera de rango", () => {
    expect(() => validarAjustesAdelanto({ activo: true, porcentaje: 5, minutosPlazo: 30 })).toThrow(ErrorValidacion);
    expect(() => validarAjustesAdelanto({ activo: true, porcentaje: 50, minutosPlazo: 500 })).toThrow(ErrorValidacion);
    expect(validarAjustesAdelanto({ activo: true, porcentaje: 100, minutosPlazo: 15 })).toEqual({ activo: true, porcentaje: 100, minutosPlazo: 15 });
  });

  it("el QR vale un año", () => {
    const qr = cuenta().qr!;
    expect(+qr.venceEn - +HOY).toBe(365 * DIA);
    expect(qrVigente(qr, new Date(+HOY + 364 * DIA))).toBe(true);
    expect(qrVigente(qr, new Date(+HOY + 366 * DIA))).toBe(false);
  });

  it("solo pide adelanto si está activo y el QR sigue vigente", () => {
    expect(exigeAdelanto(cuenta(), HOY)).toBe(true);
    expect(exigeAdelanto(cuenta({ ajustes: { activo: false, porcentaje: 50, minutosPlazo: 30 } }), HOY)).toBe(false);
    expect(exigeAdelanto(cuenta({ qr: null }), HOY)).toBe(false);
    expect(exigeAdelanto(cuenta(), new Date(+HOY + 400 * DIA))).toBe(false);
  });

  it("avisa una sola vez en el último mes del QR", () => {
    const casiVence = new Date(+HOY + 340 * DIA);
    expect(debeAvisarVencimiento(cuenta(), new Date(+HOY + 300 * DIA))).toBe(false);
    expect(debeAvisarVencimiento(cuenta(), casiVence)).toBe(true);
    expect(debeAvisarVencimiento(cuenta({ avisoVencimientoEn: casiVence }), new Date(+casiVence + DIA))).toBe(false);
  });

  it("redondea el monto hacia arriba al boliviano y no pasa del precio", () => {
    expect(montoAdelanto(5000, 50)).toBe(2500);
    expect(montoAdelanto(4500, 50)).toBe(2300);
    expect(montoAdelanto(6500, 100)).toBe(6500);
    expect(montoAdelanto(50, 50)).toBe(50);
  });

  it("los botones llevan el id del pago", () => {
    const id = "6f1c4a3e-2b1d-4c8e-9a7f-0e5d3c2b1a90";
    expect(leerBotonAdelanto(idBotonAdelanto.recibido(id))).toEqual({ aprobado: true, pagoId: id });
    expect(leerBotonAdelanto(idBotonAdelanto.noLlego(id))).toEqual({ aprobado: false, pagoId: id });
    expect(leerBotonAdelanto("ad:ok:nada")).toBeNull();
    expect(leerBotonAdelanto(null)).toBeNull();
  });
});
