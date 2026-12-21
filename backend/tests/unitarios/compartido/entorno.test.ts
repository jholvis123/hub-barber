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

  it("mantiene las altas y el envío de datos reales desactivados por defecto", () => {
    expect(cargarEntorno(base)).toMatchObject({
      WHATSAPP_IA_CLAVE_MAESTRA: "", WHATSAPP_IA_DATOS_REALES: false,
      WHATSAPP_SIGNUP_HABILITADO: false, WHATSAPP_COEXISTENCIA_HABILITADA: false,
      WHATSAPP_IA_MAX_ENTRADA: 6000, WHATSAPP_IA_MAX_SALIDA: 192, WHATSAPP_IA_TIMEOUT_MS: 6000,
    });
  });

  it("acepta una clave de 32 bytes en hexadecimal y reporta el nombre sin imprimir entradas inválidas", () => {
    const hexadecimalDePrueba = "A1".repeat(32);
    expect(cargarEntorno({ ...base, WHATSAPP_IA_CLAVE_MAESTRA: hexadecimalDePrueba }).WHATSAPP_IA_CLAVE_MAESTRA).toBe(hexadecimalDePrueba);
    const invalida = "valor de prueba que no debe aparecer en diagnósticos";
    expect(() => cargarEntorno({ ...base, WHATSAPP_IA_CLAVE_MAESTRA: invalida })).toThrow(/WHATSAPP_IA_CLAVE_MAESTRA/);
    expect(() => cargarEntorno({ ...base, WHATSAPP_IA_CLAVE_MAESTRA: invalida })).not.toThrow(invalida);
  });

  it.each([
    ["WHATSAPP_IA_MAX_ENTRADA", "16385"], ["WHATSAPP_IA_MAX_SALIDA", "63"], ["WHATSAPP_IA_TIMEOUT_MS", "12001"],
    ["WHATSAPP_IA_DATOS_REALES", "sin confirmar"], ["WHATSAPP_SIGNUP_HABILITADO", "sin confirmar"],
    ["WHATSAPP_COEXISTENCIA_HABILITADA", "sin confirmar"], ["DATABASE_URL", ""],
  ])("rechaza un valor inválido de %s", (clave, valor) => {
    expect(() => cargarEntorno({ ...base, [clave]: valor })).toThrow(clave);
  });
});
