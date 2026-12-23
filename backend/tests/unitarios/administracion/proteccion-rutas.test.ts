import fastifyCookie from "@fastify/cookie";
import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { ErrorNoAutenticado } from "../../../src/domain/compartido/error-dominio.js";
import { manejadorErrores } from "../../../src/api/http/compartido/manejador-errores.js";
import type { ValidarSesion } from "../../../src/application/sesiones/casos/validar-sesion.js";
import type { Rol } from "../../../src/domain/sesiones/rol.js";
import { registrarRutaAgendaBarbero } from "../../../src/api/http/reservas/agenda-barbero.rutas.js";
import { ConsultarAgendaBarbero } from "../../../src/application/reservas/casos/consultar-agenda-barbero.js";
import {
  exigirCabeceraPanel,
  requerirBarberiaPropia,
  requerirEquipoBarberia,
  requerirRol,
  requerirSesion,
} from "../../../src/api/http/sesiones/requerir-administrador.js";

const MIA = "11111111-1111-4111-8111-111111111111";
const OTRA = "22222222-2222-4222-8222-222222222222";
const BARBERO = "33333333-3333-4333-8333-333333333333";

/** Servidor mínimo con los mismos ganchos que /api/admin. */
async function servidor(desde = "2026-12-14T04:00Z", hasta = "2026-12-15T04:00Z") {
  const validar = {
    ejecutar: async (token?: string) => {
      const rol: Rol | null = token === "super" ? "SUPERADMIN" : token === "dueno" ? "DUENO" : token === "barbero" ? "BARBERO" : token === "cajero" ? "CAJERO" : null;
      if (!rol) throw new ErrorNoAutenticado("Inicia sesión");
      return { sesionId: "s", administrador: {
        id: "a", correo: "a@b.bo", nombre: "A", rol,
        barberiaId: rol === "SUPERADMIN" ? null : MIA,
        barberoId: rol === "BARBERO" ? BARBERO : null,
      } };
    },
  } as unknown as ValidarSesion;

  const app = Fastify();
  app.setErrorHandler(manejadorErrores);
  await app.register(fastifyCookie);
  app.addHook("onRequest", exigirCabeceraPanel);
  app.post("/sesion", async () => ({ ok: true }));
  await app.register(async (conSesion) => {
    conSesion.addHook("onRequest", requerirSesion(validar));
    registrarRutaAgendaBarbero(conSesion, new ConsultarAgendaBarbero({
      barberia: async () => ({ moneda: "BOB", zonaHoraria: "America/La_Paz" }),
      listar: async (filtro) => {
        expect(filtro).toEqual({ barberiaId: MIA, barberoId: BARBERO, desde: new Date(desde), hasta: new Date(hasta) });
        return [{
          id: "cita", inicio: new Date("2026-12-14T14:00Z"), fin: new Date("2026-12-14T14:30Z"),
          estado: "CONFIRMADA", precioCentavos: 1000, notas: "Privadas", creadoEn: new Date("2026-12-13T18:00Z"), llegada: null, llegadaEn: null,
          barbero: { id: BARBERO, nombre: "Barbero" }, servicio: { id: "corte", nombre: "Corte" },
          cliente: { id: "cliente", nombre: "Ana", telefono: "+59170000000" }, cobro: null, adelanto: null,
        }];
      },
    }, { ahora: () => new Date("2026-12-15T02:00Z") }));
    await conSesion.register(async (superadmin) => {
      superadmin.addHook("onRequest", requerirRol(["SUPERADMIN"]));
      superadmin.get("/barberias", async () => ["ok"]);
      superadmin.post("/barberias", async () => ({ creada: true }));
    });
    await conSesion.register(async (equipo) => {
      equipo.addHook("onRequest", requerirEquipoBarberia(["DUENO", "CAJERO"]));
      equipo.get("/barberias/:barberiaId/reservas", async () => ["ok"]);
    });
    await conSesion.register(async (barberia) => {
      barberia.addHook("onRequest", requerirBarberiaPropia);
      barberia.patch("/barberias/:barberiaId", async () => ({ ok: true }));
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

  it("el dueño solo entra a su barbería; el superadmin a todas", async () => {
    const app = await servidor();
    const pedir = (id: string, token: string) =>
      app.inject({ method: "GET", url: `/barberias/${id}/reservas`, cookies: { sesion_admin: token } });
    expect((await pedir(MIA, "dueno")).statusCode).toBe(200);
    expect((await pedir(OTRA, "dueno")).statusCode).toBe(403);
    expect((await pedir(OTRA, "super")).statusCode).toBe(200);
    expect((await pedir(MIA, "inventado")).statusCode).toBe(401);
  });

  it("el cajero ve la agenda de su barbería, pero no edita sus datos", async () => {
    const app = await servidor();
    const agenda = (id: string) => app.inject({ url: `/barberias/${id}/reservas`, cookies: { sesion_admin: "cajero" } });
    expect((await agenda(MIA)).statusCode).toBe(200);
    expect((await agenda(OTRA)).statusCode).toBe(403);
    const editar = (token: string) => app.inject({
      method: "PATCH", url: `/barberias/${MIA}`, cookies: { sesion_admin: token }, headers: { "x-panel": "1" }, payload: {},
    });
    expect((await editar("cajero")).statusCode).toBe(403);
    expect((await editar("dueno")).statusCode).toBe(200);
    expect((await app.inject({ url: "/barberias", cookies: { sesion_admin: "cajero" } })).statusCode).toBe(403);
  });

  it("el barbero recibe solo su agenda del día local, sin datos administrativos", async () => {
    const app = await servidor();
    try {
      const propia = await app.inject({ url: "/mi-agenda", cookies: { sesion_admin: "barbero" } });
      expect(propia.statusCode).toBe(200);
      expect(propia.json()).toEqual({
        fecha: "2026-12-14", hoy: "2026-12-14", zonaHoraria: "America/La_Paz",
        citas: [{ id: "cita", cliente: "Ana", servicio: "Corte", estado: "CONFIRMADA",
          inicio: "2026-12-14T14:00:00.000Z", fin: "2026-12-14T14:30:00.000Z" }],
      });
      expect((await app.inject({ url: `/mi-agenda?barberoId=${OTRA}`, cookies: { sesion_admin: "barbero" } })).statusCode).toBe(400);
      expect((await app.inject({ url: `/barberias/${MIA}/reservas`, cookies: { sesion_admin: "barbero" } })).statusCode).toBe(403);
      expect((await app.inject({ url: "/mi-agenda", cookies: { sesion_admin: "dueno" } })).statusCode).toBe(403);
      expect((await app.inject({ url: "/mi-agenda" })).statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it("la semana usa el domingo y la medianoche local y conserva el ámbito del barbero", async () => {
    const app = await servidor("2026-12-13T04:00Z", "2026-12-20T04:00Z");
    try {
      const cookies = { sesion_admin: "barbero" };
      const semana = await app.inject({ url: "/mi-agenda?vista=semana&dia=2026-12-16", cookies });
      expect(semana.statusCode).toBe(200);
      expect(semana.headers["cache-control"]).toBe("no-store");
      expect(semana.json()).toMatchObject({ fecha: "2026-12-16", hoy: "2026-12-14", citas: [{ cliente: "Ana", servicio: "Corte" }] });
      expect((await app.inject({ url: `/mi-agenda?vista=semana&barberoId=${OTRA}`, cookies })).statusCode).toBe(400);
      expect((await app.inject({ url: "/mi-agenda?vista=mes", cookies })).statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });
});
