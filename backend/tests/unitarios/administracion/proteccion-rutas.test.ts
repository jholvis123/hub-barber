import fastifyCookie from "@fastify/cookie";
import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { ErrorNoAutenticado } from "../../../src/compartido/dominio/errores/error-dominio.js";
import { manejadorErrores } from "../../../src/compartido/presentacion/http/errores/manejador-errores.js";
import type { ValidarSesion } from "../../../src/modulos/identidad/aplicacion/casos-uso/validar-sesion.js";
import type { Rol } from "../../../src/modulos/identidad/dominio/objetos-valor/rol.js";
import {
  exigirCabeceraPanel,
  requerirRol,
  requerirSesion,
} from "../../../src/modulos/identidad/presentacion/middlewares/requerir-administrador.js";

/** Servidor mínimo con los mismos ganchos que /api/admin. Tokens válidos: "super" y "dueno". */
async function servidor() {
  const validar = {
    ejecutar: async (token?: string) => {
      const rol: Rol | null = token === "super" ? "SUPERADMIN" : token === "dueno" ? "DUENO" : null;
      if (!rol) throw new ErrorNoAutenticado("Inicia sesión");
      return { sesionId: "s", administrador: { id: "a", correo: "a@b.bo", nombre: "A", rol, barberiaId: null } };
    },
  } as unknown as ValidarSesion;

  const app = Fastify();
  app.setErrorHandler(manejadorErrores);
  await app.register(fastifyCookie);
  app.addHook("onRequest", exigirCabeceraPanel);
  app.post("/sesion", async () => ({ ok: true }));
  await app.register(async (conSesion) => {
    conSesion.addHook("onRequest", requerirSesion(validar));
    await conSesion.register(async (superadmin) => {
      superadmin.addHook("onRequest", requerirRol(["SUPERADMIN"]));
      superadmin.get("/barberias", async () => ["ok"]);
      superadmin.post("/barberias", async () => ({ creada: true }));
    });
  });
  return app;
}

describe("protección de /api/admin", () => {
  it("sin cookie: 401; con sesión de otro rol: 403; superadmin: 200", async () => {
    const app = await servidor();
    expect((await app.inject({ method: "GET", url: "/barberias" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/barberias", cookies: { sesion_admin: "inventado" } })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/barberias", cookies: { sesion_admin: "dueno" } })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/barberias", cookies: { sesion_admin: "super" } })).statusCode).toBe(200);
  });

  it("cambios sin la cabecera del panel se rechazan (CSRF), incluso con sesión", async () => {
    const app = await servidor();
    const sinCabecera = await app.inject({ method: "POST", url: "/barberias", cookies: { sesion_admin: "super" }, payload: {} });
    expect(sinCabecera.statusCode).toBe(403);
    const conCabecera = await app.inject({ method: "POST", url: "/barberias", cookies: { sesion_admin: "super" }, headers: { "x-panel": "1" }, payload: {} });
    expect(conCabecera.statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/sesion", payload: {} })).statusCode).toBe(403);
  });
});
