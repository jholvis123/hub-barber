import { randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("mi trabajo: el barbero ve cada servicio que hizo, si fue registro rápido y cuánto le toca de cada uno", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const origen = "https://panel.example.invalid";
  const app = await crearServidor({ logger: pino({ level: "silent" }), origenesPermitidos: [origen], verificarBaseDatos: async () => true });
  const barberia = await db.barberia.create({ data: { nombre: "Trabajo", slug: `trabajo-${randomUUID()}` } });
  try {
    await registrarModulos(app, { db, logger: pino({ level: "silent" }), cola: { encolar: async () => {}, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_PANEL_ADMIN: origen, URL_FRONTEND: "https://web.example.invalid",
        SECRETO_ENLACES: "secreto-ficticio-para-mi-trabajo" }) });
    const contrasena = "clave de prueba de mi trabajo";
    const hashContrasena = await new HasheadorScrypt().hashear(contrasena);
    const entrar = async (datos: { rol: "DUENO" | "BARBERO"; barberoId?: string }) => {
      const a = await db.administrador.create({ data: { ...datos, barberiaId: datos.rol === "BARBERO" ? null : barberia.id,
        correo: `${randomUUID()}@example.invalid`, hashContrasena, nombre: "Prueba" } });
      const r = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1", origin: origen }, payload: { correo: a.correo, contrasena } });
      expect(r.statusCode).toBe(200);
      return { "x-panel": "1", origin: origen, cookie: String(r.headers["set-cookie"]).split(";")[0]! };
    };
    const dueno = await entrar({ rol: "DUENO" });
    const api = (method: "GET" | "POST" | "PUT", ruta: string, payload?: object) =>
      app.inject({ method, url: `/api/admin/barberias/${barberia.id}${ruta}`, headers: dueno, ...(payload ? { payload } : {}) });

    const corte = await db.servicio.create({ data: { barberiaId: barberia.id, nombre: "Corte", precioCentavos: 3000, duracionMin: 30 } });
    const bigote = await db.servicio.create({ data: { barberiaId: barberia.id, nombre: "Bigote", precioCentavos: 1500, duracionMin: 15 } });
    const diego = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Diego" } });
    const mateo = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Mateo" } });
    for (const b of [diego, mateo]) expect((await api("PUT", `/barberos/${b.id}/acuerdo`, { modalidad: "comisionFija", porcentaje: 40 })).statusCode).toBe(200);

    // Registro rápido de un corte (Bs 30) y un bigote con cita cobrado por QR (Bs 15).
    expect((await api("POST", "/citas-rapidas", { servicioId: corte.id, barberoId: diego.id, montoCentavos: 3000 })).statusCode).toBe(201);
    const luis = await db.cliente.create({ data: { barberiaId: barberia.id, telefono: "+59170000001", nombre: "Luis Rojas" } });
    const ahora = Date.now();
    const cita = await db.reserva.create({ data: { barberiaId: barberia.id, barberoId: diego.id, clienteId: luis.id, servicioId: bigote.id,
      inicio: new Date(ahora - 20 * 60_000), fin: new Date(ahora - 5 * 60_000), precioCentavos: 1500, estado: "CONFIRMADA" } });
    const cobro = await api("POST", `/reservas/${cita.id}/cobro`, { metodo: "QR", barberoId: diego.id });
    expect(cobro.statusCode, cobro.body).toBe(200);
    // Una por atender, una que no vino y un servicio de otro barbero.
    await db.reserva.create({ data: { barberiaId: barberia.id, barberoId: diego.id, clienteId: luis.id, servicioId: corte.id,
      inicio: new Date(ahora + 60_000), fin: new Date(ahora + 31 * 60_000), precioCentavos: 3000, estado: "PENDIENTE" } });
    await db.reserva.create({ data: { barberiaId: barberia.id, barberoId: diego.id, clienteId: luis.id, servicioId: corte.id,
      inicio: new Date(ahora - 40 * 60_000), fin: new Date(ahora - 30 * 60_000), precioCentavos: 3000, estado: "NO_ASISTIO" } });
    expect((await api("POST", "/citas-rapidas", { servicioId: corte.id, barberoId: mateo.id, montoCentavos: 9900 })).statusCode).toBe(201);

    const suyo = await entrar({ rol: "BARBERO", barberoId: diego.id });
    const r = await app.inject({ url: "/api/admin/mi-trabajo?rango=hoy", headers: suyo });
    expect(r.statusCode, r.body).toBe(200);
    const t = r.json() as {
      resumen: { servicios: number; conCita: number; rapidas: number; noVinieron: number; porAtender: number; comisionTexto: string };
      porServicio: { servicio: string; cantidad: number; rapidas: number; comisionCentavos: number }[];
      hechos: { servicio: string; cliente: string | null; rapida: boolean; metodo: string; comisionCentavos: number; porcentajeComision: number }[];
      porAtender: { servicio: string; cliente: string }[];
    };
    expect(t.resumen).toMatchObject({ servicios: 2, conCita: 1, rapidas: 1, noVinieron: 1, porAtender: 1 });
    expect(t.resumen.comisionTexto).toContain("18");
    expect(t.porServicio).toEqual([
      expect.objectContaining({ servicio: "Corte", cantidad: 1, rapidas: 1, comisionCentavos: 1200 }),
      expect.objectContaining({ servicio: "Bigote", cantidad: 1, rapidas: 0, comisionCentavos: 600 }),
    ]);
    expect(t.hechos).toEqual(expect.arrayContaining([
      expect.objectContaining({ servicio: "Corte", cliente: null, rapida: true, metodo: "EFECTIVO", comisionCentavos: 1200, porcentajeComision: 40 }),
      expect.objectContaining({ servicio: "Bigote", cliente: "Luis Rojas", rapida: false, metodo: "QR", comisionCentavos: 600 }),
    ]));
    expect(t.porAtender).toEqual([expect.objectContaining({ servicio: "Corte", cliente: "Luis Rojas" })]);
    expect(JSON.stringify(t)).not.toContain("9900");

    // El periodo coincide con Mis pagos; el dueño no entra a esta ruta y un rango inventado no vale.
    const periodo = (await app.inject({ url: "/api/admin/mi-trabajo?rango=periodo", headers: suyo })).json() as { resumen: { servicios: number } };
    expect(periodo.resumen.servicios).toBe(2);
    const mis = (await app.inject({ url: "/api/admin/mis-pagos", headers: suyo })).json() as { actual: { totalCentavos: number } };
    expect(mis.actual.totalCentavos).toBe(1800);
    expect((await app.inject({ url: "/api/admin/mi-trabajo", headers: dueno })).statusCode).toBe(403);
    expect((await app.inject({ url: "/api/admin/mi-trabajo?rango=anio", headers: suyo })).statusCode).toBe(400);
  } finally {
    await app.close();
    await db.barberia.delete({ where: { id: barberia.id } });
    await db.$disconnect();
  }
}, 60_000);
