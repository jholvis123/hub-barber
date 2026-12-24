import { randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("el superadmin elimina barberías, usuarios y dueños; con historial la barbería se archiva", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const logger = pino({ level: "silent" });
  const origen = "https://panel.example.invalid";
  const app = await crearServidor({ logger, origenesPermitidos: [origen], verificarBaseDatos: async () => true });
  const barberias: string[] = [];
  const cuentas: string[] = [];
  try {
    await registrarModulos(app, { db, logger, cola: { encolar: async () => {}, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_PANEL_ADMIN: origen, URL_FRONTEND: "https://web.example.invalid",
        SECRETO_ENLACES: "secreto-ficticio-para-eliminar-desde-superadmin" }) });
    const contrasena = "clave de prueba del superadmin";
    const hashContrasena = await new HasheadorScrypt().hashear(contrasena);
    const cuenta = async (datos: { rol: "SUPERADMIN" | "DUENO" | "CAJERO"; barberiaId?: string }) => {
      const a = await db.administrador.create({ data: { ...datos, correo: `${randomUUID()}@example.invalid`, hashContrasena, nombre: "Cuenta de prueba" } });
      cuentas.push(a.id);
      return a;
    };
    const superadmin = await cuenta({ rol: "SUPERADMIN" });
    const login = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1", origin: origen },
      payload: { correo: superadmin.correo, contrasena } });
    expect(login.statusCode).toBe(200);
    const headers = { "x-panel": "1", origin: origen, cookie: String(login.headers["set-cookie"]).split(";")[0]! };
    const crearBarberia = async (nombre: string) => {
      const b = await db.barberia.create({ data: { nombre, slug: `chau-${randomUUID()}`, whatsappPhoneNumberId: `pn-${randomUUID().slice(0, 8)}` } });
      barberias.push(b.id);
      return b;
    };
    const eliminar = (id: string, confirmacion: string) =>
      app.inject({ method: "DELETE", url: `/api/admin/barberias/${id}`, headers, payload: { confirmacion } });

    // Sin historial: se borra con todo lo suyo.
    const vacia = await crearBarberia("Barbería Vacía");
    await db.servicio.create({ data: { barberiaId: vacia.id, nombre: "Corte", precioCentavos: 3000, duracionMin: 30 } });
    await db.barbero.create({ data: { barberiaId: vacia.id, nombre: "Diego" } });
    await db.cliente.create({ data: { barberiaId: vacia.id, telefono: "+59170000901" } });
    expect((await eliminar(vacia.id, "otra")).statusCode).toBe(400);
    expect((await eliminar(vacia.id, "Barbería Vacía")).json()).toEqual({ resultado: "eliminado" });
    expect(await db.barberia.findUnique({ where: { id: vacia.id } })).toBeNull();

    // Con historial: se archiva, su equipo pierde el acceso, se libera el enlace y la cita se conserva.
    const usada = await crearBarberia("Barbería Usada");
    const servicio = await db.servicio.create({ data: { barberiaId: usada.id, nombre: "Corte", precioCentavos: 3000, duracionMin: 30 } });
    const barbero = await db.barbero.create({ data: { barberiaId: usada.id, nombre: "Diego" } });
    const cliente = await db.cliente.create({ data: { barberiaId: usada.id, telefono: "+59170000902" } });
    const reserva = await db.reserva.create({ data: { barberiaId: usada.id, barberoId: barbero.id, clienteId: cliente.id, servicioId: servicio.id,
      inicio: new Date("2026-01-02T14:00:00Z"), fin: new Date("2026-01-02T14:30:00Z"), estado: "COMPLETADA", precioCentavos: 3000 } });
    const dueno = await cuenta({ rol: "DUENO", barberiaId: usada.id });
    expect((await eliminar(usada.id, "Barbería Usada")).json()).toEqual({ resultado: "archivado" });
    expect(await db.reserva.findUnique({ where: { id: reserva.id }, select: { id: true } })).toEqual({ id: reserva.id });
    const archivada = await db.barberia.findUniqueOrThrow({ where: { id: usada.id } });
    expect(archivada).toMatchObject({ activa: false, eliminadaEn: expect.any(Date), whatsappPhoneNumberId: null });
    expect(archivada.slug).not.toBe(usada.slug);
    expect(await db.administrador.findUnique({ where: { id: dueno.id }, select: { activo: true } })).toEqual({ activo: false });
    const lista = (await app.inject({ url: "/api/admin/barberias", headers })).json() as { id: string }[];
    expect(lista.some((b) => b.id === usada.id)).toBe(false);
    expect((await app.inject({ url: `/api/admin/barberias/${usada.id}`, headers })).statusCode).toBe(404);
    expect((await eliminar(usada.id, "Barbería Usada")).statusCode).toBe(404);
    // El enlace queda libre para otra barbería.
    expect((await app.inject({ method: "POST", url: "/api/admin/barberias", headers, payload: { slug: usada.slug, nombre: "Nueva" } })).statusCode).toBe(201);
    barberias.push((await db.barberia.findUniqueOrThrow({ where: { slug: usada.slug } })).id);

    // Usuarios y dueños: se borran sus cuentas; el superadmin no se puede borrar así.
    const otra = await crearBarberia("Otra");
    const cajero = await cuenta({ rol: "CAJERO", barberiaId: otra.id });
    const duenoOtra = await cuenta({ rol: "DUENO", barberiaId: otra.id });
    expect((await app.inject({ method: "DELETE", url: `/api/admin/usuarios/${cajero.id}`, headers })).statusCode).toBe(204);
    expect(await db.administrador.findUnique({ where: { id: cajero.id } })).toBeNull();
    expect((await app.inject({ method: "DELETE", url: `/api/admin/usuarios/${superadmin.id}`, headers })).statusCode).toBe(404);
    expect((await app.inject({ method: "DELETE", url: `/api/admin/barberias/${usada.id}/duenos/${duenoOtra.id}`, headers })).statusCode).toBe(404);
    expect((await app.inject({ method: "DELETE", url: `/api/admin/barberias/${otra.id}/duenos/${duenoOtra.id}`, headers })).statusCode).toBe(204);
    expect(await db.administrador.findUnique({ where: { id: duenoOtra.id } })).toBeNull();
    expect(await db.registroAuditoria.count({ where: { accion: { in: ["barberia.eliminar", "administrador.eliminar"] }, administradorId: superadmin.id } })).toBe(4);
  } finally {
    await app.close();
    await db.barberia.deleteMany({ where: { id: { in: barberias } } });
    await db.administrador.deleteMany({ where: { id: { in: cuentas } } });
    await db.$disconnect();
  }
}, 30_000);
