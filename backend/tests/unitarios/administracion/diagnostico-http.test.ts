import pino from "pino";
import { expect, it } from "vitest";
import { crearServidor } from "../../../src/api/http/compartido/servidor.js";

it("correlaciona los 500 y omite el mensaje original, las causas y los datos de la petición", async () => {
  const logs: string[] = [];
  const app = await crearServidor({
    logger: pino({ level: "error" }, { write: (linea) => { logs.push(linea); } }),
    origenesPermitidos: [],
    verificarBaseDatos: async () => true,
  });
  const sensible = "clave-ficticia-en-el-mensaje";
  const correo = "cliente-ficticio@example.invalid";
  app.get("/privado/:cliente", () => {
    const error = new Error(`${sensible}\n${correo}`, { cause: new Error("detalle-privado-de-la-causa") });
    error.stack = `Error: ${error.message}\n    at consulta (C:\\Users\\usuario-local\\repo\\src\\api\\ejemplo.ts:20:5)`;
    throw error;
  });
  try {
    const r = await app.inject({ url: `/privado/${correo}?token=${sensible}`, headers: {
      "request-id": sensible, authorization: `Bearer ${sensible}`,
    } });
    expect(r.statusCode).toBe(500);
    expect(r.json()).toEqual({ error: { codigo: "ERROR_INTERNO", mensaje: "Error interno del servidor" } });
    expect(r.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/i);
    expect(logs).toHaveLength(1);
    expect(JSON.parse(logs[0]!)).toMatchObject({
      requestId: r.headers["x-request-id"], ruta: "/privado/:cliente",
      excepcion: { tipo: "Error", codigo: "ERROR_INTERNO", mensaje: "Falló una operación interna al atender la solicitud.",
        stack: expect.stringContaining("at src/api/ejemplo.ts:20:5") },
    });
    for (const dato of [sensible, correo, "usuario-local", "detalle-privado-de-la-causa"]) {
      expect(logs[0]).not.toContain(dato);
      expect(r.body).not.toContain(dato);
    }
  } finally {
    await app.close();
  }
});
