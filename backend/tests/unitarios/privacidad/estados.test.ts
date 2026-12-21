import { describe, expect, it } from "vitest";
import { comprobarCambioPrivacidad, solicitudAbierta } from "../../../src/domain/privacidad/estados.js";
import { CodigosPrivacidadNode } from "../../../src/infrastructure/seguridad/codigos-privacidad.js";
import { validarSlug } from "../../../src/domain/barberias/configuracion-barberia.js";

describe("solicitudes de privacidad", () => {
  it("requiere revisión y verificación antes de resolver", () => {
    expect(() => comprobarCambioPrivacidad("pendiente", "resuelta", false)).toThrow();
    expect(() => comprobarCambioPrivacidad("en_revision", "verificada", false)).toThrow();
    expect(() => comprobarCambioPrivacidad("en_revision", "verificada", true)).not.toThrow();
    expect(() => comprobarCambioPrivacidad("verificada", "resuelta", false)).not.toThrow();
    expect(() => comprobarCambioPrivacidad("rechazada", "verificada", true)).toThrow();
    expect(solicitudAbierta("resuelta")).toBe(false);
  });

  it("genera códigos independientes que se buscan mediante huellas", () => {
    const codigos = new CodigosPrivacidadNode("secreto-local-de-pruebas");
    const codigo = codigos.generar();
    expect(codigo).toMatch(/^[\w-]{43}$/);
    expect(codigos.generar()).not.toBe(codigo);
    expect(codigos.huella(codigo)).toMatch(/^[a-f0-9]{64}$/);
    expect(codigos.claveLimite("alta", "127.0.0.1")).not.toBe(codigos.claveLimite("buzon", "127.0.0.1"));
  });

  it.each(["privacidad", "terminos", "eliminacion-de-datos", "solicitudes-privacidad"])("reserva la ruta %s", (ruta) => {
    expect(() => validarSlug(ruta)).toThrow("reservado");
  });
});
