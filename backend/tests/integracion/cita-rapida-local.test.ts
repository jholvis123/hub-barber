import { randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { RepositorioCitaRapidaPrisma } from "../../src/infrastructure/persistencia/caja/repositorio-cita-rapida-prisma.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("cita rápida: el dueño registra servicio, monto y barbero; cobra, reparte la comisión y entra en la caja", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const origen = "https://panel.example.invalid";
  const app = await crearServidor({ logger: pino({ level: "silent" }), origenesPermitidos: [origen], verificarBaseDatos: async () => true });
  const barberia = await db.barberia.create({ data: { nombre: "Rápida", slug: `rapida-${randomUUID()}` } });
  try {
    await registrarModulos(app, { db, logger: pino({ level: "silent" }), cola: { encolar: async () => {}, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_PANEL_ADMIN: origen, URL_FRONTEND: "https://web.example.invalid",
        SECRETO_ENLACES: "secreto-ficticio-para-citas-rapidas" }) });
    const contrasena = "clave de prueba de cita rapida";
    const hashContrasena = await new HasheadorScrypt().hashear(contrasena);
    const entrar = async (datos: { rol: "DUENO" | "CAJERO" | "BARBERO"; barberoId?: string }) => {
      const a = await db.administrador.create({ data: { ...datos, barberiaId: datos.rol === "BARBERO" ? null : barberia.id,
        correo: `${randomUUID()}@example.invalid`, hashContrasena, nombre: "Prueba" } });
      const r = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1", origin: origen }, payload: { correo: a.correo, contrasena } });
      expect(r.statusCode).toBe(200);
      return { "x-panel": "1", origin: origen, cookie: String(r.headers["set-cookie"]).split(";")[0]! };
    };
    const dueno = await entrar({ rol: "DUENO" });
    const cajero = await entrar({ rol: "CAJERO" });
    const api = (headers: Record<string, string>, method: "GET" | "POST" | "PUT", ruta: string, payload?: object) =>
      app.inject({ method, url: `/api/admin/barberias/${barberia.id}${ruta}`, headers, ...(payload ? { payload } : {}) });

    const corte = await db.servicio.create({ data: { barberiaId: barberia.id, nombre: "Corte", precioCentavos: 2000, duracionMin: 30 } });
    const diego = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Diego" } });
    expect((await api(dueno, "PUT", `/barberos/${diego.id}/acuerdo`, { modalidad: "comisionFija", porcentaje: 40 })).statusCode).toBe(200);
    const opciones = (await api(dueno, "GET", "/citas-rapidas/opciones")).json() as { servicios: { id: string }[]; barberos: { id: string }[] };
    expect(opciones.servicios.map((s) => s.id)).toEqual([corte.id]);
    expect(opciones.barberos.map((b) => b.id)).toEqual([diego.id]);

    // Solo el dueño.
    expect((await api(cajero, "POST", "/citas-rapidas", { servicioId: corte.id, barberoId: diego.id, montoCentavos: 3500 })).statusCode).toBe(403);

    // Caja cerrada: se guarda igual y entra en la próxima caja. El monto es el que se dijo (35, no los 20 de lista).
    const r = await api(dueno, "POST", "/citas-rapidas", { servicioId: corte.id, barberoId: diego.id, montoCentavos: 3500 });
    expect(r.statusCode, r.body).toBe(201);
    const cita = r.json() as { reservaId: string; comisionCentavos: number; porcentajeComision: number; enCaja: boolean };
    expect(cita).toMatchObject({ comisionCentavos: 1400, porcentajeComision: 40, enCaja: false });
    const guardada = await db.reserva.findUniqueOrThrow({ where: { id: cita.reservaId }, include: { cobro: true, cliente: true } });
    expect(guardada).toMatchObject({ estado: "COMPLETADA", precioCentavos: 3500, barberoId: diego.id });
    expect(guardada.cobro).toMatchObject({ cobradoCentavos: 3500, descuentoCentavos: 0, comisionCentavos: 1400, metodo: "EFECTIVO", cajaId: null });
    expect(guardada.cliente).toMatchObject({ dePaso: true, telefono: "de-paso" });
    expect(guardada.fin.getTime() - guardada.inicio.getTime()).toBe(30 * 60_000);

    const abierta = await api(dueno, "POST", "/caja/abrir", { inicialCentavos: 0 });
    expect(abierta.statusCode).toBe(200);
    expect((await db.cobro.findUniqueOrThrow({ where: { reservaId: cita.reservaId } })).cajaId).not.toBeNull();

    // Con la caja abierta entra directo; el mismo id no se registra dos veces.
    const segunda = await api(dueno, "POST", "/citas-rapidas", { servicioId: corte.id, barberoId: diego.id, montoCentavos: 1500 });
    expect(segunda.json()).toMatchObject({ enCaja: true, comisionCentavos: 600 });
    const caja = (await api(dueno, "GET", "/caja")).json() as { esperadoCentavos?: number; cobros?: unknown[] };
    expect(JSON.stringify(caja)).toContain("5000");

    // El botón del bot lleva el id de la cita: tocarlo dos veces no registra dos.
    const repo = new RepositorioCitaRapidaPrisma(db);
    const datos = { reservaId: randomUUID(), barberiaId: barberia.id, barberoId: diego.id, servicioId: corte.id, inicio: new Date(Date.now() - 60_000), fin: new Date(),
      cobro: { cajaId: null, metodo: "EFECTIVO" as const, precioCentavos: 100, descuentoCentavos: 0, descuentoPor: null, cobradoCentavos: 100, adelantoCentavos: 0,
        modalidad: null, porcentajeComision: 0, baseComisionCentavos: 0, comisionCentavos: 0, registradoPorId: null, creadoEn: new Date() } };
    await repo.registrar(datos);
    await expect(repo.registrar(datos)).rejects.toThrow("Esa cita rápida ya se registró");
    await db.reserva.delete({ where: { id: datos.reservaId } }).catch(() => db.cobro.deleteMany({ where: { reservaId: datos.reservaId } }));

    // Un solo cliente de paso, que no aparece en Clientes ni suma sellos.
    expect(await db.cliente.count({ where: { barberiaId: barberia.id } })).toBe(1);
    expect(await db.movimientoSello.count({ where: { cliente: { barberiaId: barberia.id } } })).toBe(0);
    const clientes = (await api(dueno, "GET", "/clientes")).json() as unknown[];
    expect(clientes).toEqual([]);

    // Diego lo ve en sus pagos; el dueño en Pagos del equipo.
    const suyo = await entrar({ rol: "BARBERO", barberoId: diego.id });
    const mis = (await app.inject({ url: "/api/admin/mis-pagos", headers: suyo })).json() as { actual: { totalCentavos: number; servicios: number } };
    expect(mis.actual).toMatchObject({ totalCentavos: 2000, servicios: 2 });
    const equipo = (await api(dueno, "GET", "/pagos")).json() as { liquidaciones: { barbero: { id: string }; totalCentavos: number }[] };
    expect(equipo.liquidaciones.find((l) => l.barbero.id === diego.id)?.totalCentavos).toBe(2000);
    expect(await db.registroAuditoria.count({ where: { barberiaId: barberia.id, accion: "reserva.cita_rapida" } })).toBe(2);
  } finally {
    await app.close();
    await db.barberia.delete({ where: { id: barberia.id } });
    await db.$disconnect();
  }
}, 60_000);
