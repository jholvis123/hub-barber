import { describe, expect, it } from "vitest";
import { cargarEntorno } from "../../../src/compartido/infraestructura/config/entorno.js";

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/bar",
  URL_FRONTEND: "https://reservas.example.com",
  SECRETO_ENLACES: "x".repeat(40),
};

describe("variables de entorno", () => {
  it("el puerto que asigna la plataforma (PORT) manda; si no hay, usa PUERTO o 3000", () => {
    expect(cargarEntorno({ ...base, PORT: "8080" }).PUERTO).toBe(8080);
    expect(cargarEntorno({ ...base, PORT: "8080", PUERTO: "3000" }).PUERTO).toBe(8080);
    expect(cargarEntorno({ ...base, PUERTO: "4000" }).PUERTO).toBe(4000);
    expect(cargarEntorno(base).PUERTO).toBe(3000);
  });

  it("en producción exige WhatsApp real, salvo que se permita el modo simulado a propósito", () => {
    expect(() => cargarEntorno({ ...base, NODE_ENV: "production" })).toThrow(/WHATSAPP_TOKEN/);
    expect(cargarEntorno({ ...base, NODE_ENV: "production", PERMITIR_WHATSAPP_SIMULADO: "true" }).NODE_ENV).toBe("production");
  });
});
