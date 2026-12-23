import { randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("solo elimina barberos desactivados y propios sin historial", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const logger = pino({ level: "silent" });
  const origen = "https://panel.example.invalid";
  const app = await crearServidor({ logger, origenesPermitidos: [origen], verificarBaseDatos: async () => true });
  const barberias: string[] = [];
  try {
    await registrarModulos(app, { db, logger, cola: { encolar: async () => {}, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_PANEL_ADMIN: origen, URL_FRONTEND: "https://web.example.invalid",
        SECRETO_ENLACES: "secreto-ficticio-para-lista-de-barberos" }) });
    const crearBarberia = async () => {
      const b = await db.barberia.create({ data: { nombre: "Barbería ficticia", slug: `equipo-${randomUUID()}` } });
      barberias.push(b.id);
      return b.id;
    };
    const id = await crearBarberia();
    const otra = await crearBarberia();
    const contrasena = "clave de prueba para el dueño";
    const correo = `dueno-${randomUUID()}@example.invalid`;
    const hashContrasena = await new HasheadorScrypt().hashear(contrasena);
    await db.administrador.create({ data: { barberiaId: id, rol: "DUENO", correo, hashContrasena, nombre: "Dueño de prueba" } });
    const login = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1", origin: origen }, payload: { correo, contrasena } });
    expect(login.statusCode).toBe(200);
    const headers = { "x-panel": "1", origin: origen, cookie: String(login.headers["set-cookie"]).split(";")[0]! };
    const base = `/api/admin/barberias/${id}/barberos`;
    const temporal = await db.barbero.create({ data: { barberiaId: id, nombre: "Temporal" } });
    const acceso = await db.administrador.create({ data: { barberoId: temporal.id, rol: "BARBERO",
      correo: `${randomUUID()}@example.invalid`, hashContrasena, nombre: "Acceso de prueba" } });
    const historico = await db.barbero.create({ data: { barberiaId: id, nombre: "Con historial", activo: false } });
    const ajeno = await db.barbero.create({ data: { barberiaId: otra, nombre: "Otro local", activo: false } });
    const cliente = await db.cliente.create({ data: { barberiaId: id, telefono: "+59170000801" } });
    const servicio = await db.servicio.create({ data: { barberiaId: id, nombre: "Corte", precioCentavos: 3000, duracionMin: 30 } });
    const reserva = await db.reserva.create({ data: { barberiaId: id, barberoId: historico.id, clienteId: cliente.id, servicioId: servicio.id,
      inicio: new Date("2026-01-02T14:00:00Z"), fin: new Date("2026-01-02T14:30:00Z"), estado: "CANCELADA", precioCentavos: 3000 } });
    const eliminar = (barberoId: string) => app.inject({ method: "DELETE", url: `${base}/${barberoId}`, headers });
    const activar = (activo: boolean) =>
      app.inject({ method: "PATCH", url: `${base}/${temporal.id}`, headers, payload: { activo } });
    expect((await eliminar(temporal.id)).statusCode).toBe(409);
    expect((await eliminar(ajeno.id)).statusCode).toBe(404);
    expect((await eliminar(historico.id)).statusCode).toBe(409);
    expect(await db.reserva.findUnique({ where: { id: reserva.id } })).not.toBeNull();
    expect((await activar(false)).json()).toMatchObject({ activo: false });
    expect((await activar(true)).json()).toMatchObject({ activo: true });
    expect((await eliminar(temporal.id)).statusCode).toBe(409);
    expect((await activar(false)).statusCode).toBe(200);
    expect((await eliminar(temporal.id)).statusCode).toBe(204);
    expect((await eliminar(temporal.id)).statusCode).toBe(404);
    expect(await db.administrador.findUnique({ where: { id: acceso.id } })).toBeNull();
    expect((await app.inject({ url: base, headers })).json()).toEqual([expect.objectContaining({ id: historico.id, activo: false })]);
    expect(await db.registroAuditoria.count({ where: { barberiaId: id, entidadId: temporal.id, accion: "barbero.eliminar" } })).toBe(1);
  } finally {
    await app.close();
    await db.barberia.deleteMany({ where: { id: { in: barberias } } });
    await db.$disconnect();
  }
}, 25_000);
