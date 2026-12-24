import { randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("eliminar barberos y servicios: sin historial se borran, con historial se archivan", async () => {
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
    // Otro local: no existe para este dueño.
    expect((await eliminar(ajeno.id)).statusCode).toBe(404);
    // Activo y sin historial: se borra con su acceso al panel, sin desactivarlo antes.
    const borrado = await eliminar(temporal.id);
    expect(borrado.statusCode).toBe(200);
    expect(borrado.json()).toEqual({ resultado: "eliminado" });
    expect((await eliminar(temporal.id)).statusCode).toBe(404);
    expect(await db.administrador.findUnique({ where: { id: acceso.id } })).toBeNull();
    // Con historial: se archiva y la cita sigue nombrándolo.
    const accesoHistorico = await db.administrador.create({ data: { barberoId: historico.id, rol: "BARBERO",
      correo: `${randomUUID()}@example.invalid`, hashContrasena, nombre: "Acceso histórico" } });
    expect((await eliminar(historico.id)).json()).toEqual({ resultado: "archivado" });
    expect(await db.reserva.findUnique({ where: { id: reserva.id }, select: { barberoId: true } })).toEqual({ barberoId: historico.id });
    expect(await db.barbero.findUnique({ where: { id: historico.id }, select: { activo: true, eliminadoEn: true } }))
      .toEqual({ activo: false, eliminadoEn: expect.any(Date) });
    expect(await db.administrador.findUnique({ where: { id: accesoHistorico.id }, select: { activo: true } })).toEqual({ activo: false });
    expect((await app.inject({ url: base, headers })).json()).toEqual([]);
    expect((await eliminar(historico.id)).statusCode).toBe(404);
    // Con citas próximas no se elimina: primero se pasan a otro barbero o se cancelan.
    const ocupado = await db.barbero.create({ data: { barberiaId: id, nombre: "Ocupado" } });
    await db.reserva.create({ data: { barberiaId: id, barberoId: ocupado.id, clienteId: cliente.id, servicioId: servicio.id,
      inicio: new Date(Date.now() + 86_400_000), fin: new Date(Date.now() + 88_200_000), estado: "CONFIRMADA", precioCentavos: 3000 } });
    const conCitas = await eliminar(ocupado.id);
    expect(conCitas.statusCode).toBe(409);
    expect(conCitas.json().mensaje ?? conCitas.body).toMatch(/1 cita próxima/);
    expect(await db.registroAuditoria.count({ where: { barberiaId: id, accion: "barbero.eliminar" } })).toBe(2);

    // Servicios: el que tiene citas se archiva; uno nuevo sin citas se borra.
    const rutaServicios = `/api/admin/barberias/${id}/servicios`;
    const nuevo = await db.servicio.create({ data: { barberiaId: id, nombre: "Barba", precioCentavos: 2000, duracionMin: 20 } });
    await db.barberoServicio.create({ data: { barberoId: ocupado.id, servicioId: servicio.id } });
    const quitar = (servicioId: string) => app.inject({ method: "DELETE", url: `${rutaServicios}/${servicioId}`, headers });
    expect((await quitar(nuevo.id)).json()).toEqual({ resultado: "eliminado" });
    expect(await db.servicio.findUnique({ where: { id: nuevo.id } })).toBeNull();
    expect((await quitar(servicio.id)).json()).toEqual({ resultado: "archivado" });
    expect(await db.servicio.findUnique({ where: { id: servicio.id }, select: { activo: true } })).toEqual({ activo: false });
    expect(await db.barberoServicio.count({ where: { servicioId: servicio.id } })).toBe(0);
    expect((await app.inject({ url: rutaServicios, headers })).json()).toEqual([]);
    expect((await quitar(servicio.id)).statusCode).toBe(404);
  } finally {
    await app.close();
    await db.barberia.deleteMany({ where: { id: { in: barberias } } });
    await db.$disconnect();
  }
}, 25_000);
