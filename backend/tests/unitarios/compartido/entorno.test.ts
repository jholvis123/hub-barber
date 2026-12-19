import { describe, expect, it } from "vitest";
import { cargarEntorno } from "../../../src/infrastructure/configuracion/entorno.js";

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

  it("en producción exige la firma y verificación sin requerir un token global para las conexiones dedicadas", () => {
    expect(() => cargarEntorno({ ...base, NODE_ENV: "production" })).toThrow(/WHATSAPP_APP_SECRET/);
    expect(cargarEntorno({
      ...base, NODE_ENV: "production", WHATSAPP_APP_SECRET: "ficticio", WHATSAPP_TOKEN_VERIFICACION: "ficticio",
    }).WHATSAPP_TOKEN).toBe("");
    expect(cargarEntorno({ ...base, NODE_ENV: "production", PERMITIR_WHATSAPP_SIMULADO: "true" }).NODE_ENV).toBe("production");
  });

  it("usa Graph API v25.0 por defecto y conserva una versión explícita válida", () => {
    expect(cargarEntorno(base).WHATSAPP_VERSION_API).toBe("v25.0");
    expect(cargarEntorno({ ...base, WHATSAPP_VERSION_API: "v23.0" }).WHATSAPP_VERSION_API).toBe("v23.0");
    expect(() => cargarEntorno({ ...base, WHATSAPP_VERSION_API: "25.0" })).toThrow(/WHATSAPP_VERSION_API/);
  });
});
