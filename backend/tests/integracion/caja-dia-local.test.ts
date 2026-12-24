import { randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { fechaLocal, instanteDesdeHoraLocal } from "../../src/domain/compartido/zona-horaria.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

interface Hoy {
  servicios: number; cobradoCentavos: number; efectivoCentavos: number; qrCentavos: number; adelantosRecibidosCentavos: number;
  faltaCobrarCentavos: number; sinCaja: { cobros: number; centavos: number };
  porBarbero: { barbero: { nombre: string }; atendidos: number; pendientes: number; cobradoCentavos: number; comisionCentavos: number }[];
  agenda: { cliente: string; situacion: string; montoCentavos: number }[];
}

it.skipIf(!urlPrueba)("la caja muestra el día: lo cobrado aunque la caja estuviera cerrada, lo que falta, adelantos y cada barbero", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const origen = "https://panel.example.invalid";
  const app = await crearServidor({ logger: pino({ level: "silent" }), origenesPermitidos: [origen], verificarBaseDatos: async () => true });
  const barberia = await db.barberia.create({ data: { nombre: "Caja", slug: `caja-${randomUUID()}` } });
  try {
    await registrarModulos(app, { db, logger: pino({ level: "silent" }), cola: { encolar: async () => {}, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_PANEL_ADMIN: origen, URL_FRONTEND: "https://web.example.invalid",
        SECRETO_ENLACES: "secreto-ficticio-para-caja-del-dia" }) });
    const contrasena = "clave de prueba de la caja";
    const a = await db.administrador.create({ data: { rol: "DUENO", barberiaId: barberia.id, correo: `${randomUUID()}@example.invalid`,
      hashContrasena: await new HasheadorScrypt().hashear(contrasena), nombre: "Dueño" } });
    const login = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1", origin: origen }, payload: { correo: a.correo, contrasena } });
    const headers = { "x-panel": "1", origin: origen, cookie: String(login.headers["set-cookie"]).split(";")[0]! };
    const api = (method: "GET" | "POST" | "PUT", ruta: string, payload?: object) =>
      app.inject({ method, url: `/api/admin/barberias/${barberia.id}${ruta}`, headers, ...(payload ? { payload } : {}) });

    const corte = await db.servicio.create({ data: { barberiaId: barberia.id, nombre: "Corte", precioCentavos: 3500, duracionMin: 30 } });
    const diego = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Diego" } });
    const mateo = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Mateo" } });
    for (const b of [diego, mateo]) expect((await api("PUT", `/barberos/${b.id}/acuerdo`, { modalidad: "comisionFija", porcentaje: 40 })).statusCode).toBe(200);
    const luis = await db.cliente.create({ data: { barberiaId: barberia.id, telefono: "+59170000111", nombre: "Luis" } });
    // Citas de hoy, desde la medianoche de la barbería: así la prueba no depende de la hora.
    const medianoche = instanteDesdeHoraLocal(fechaLocal(new Date(), barberia.zonaHoraria), 0, barberia.zonaHoraria);
    const cita = (minuto: number, barberoId: string, estado: "COMPLETADA" | "CONFIRMADA" | "NO_ASISTIO" | "CANCELADA") => db.reserva.create({ data: {
      barberiaId: barberia.id, barberoId, clienteId: luis.id, servicioId: corte.id, estado, precioCentavos: 3500,
      inicio: new Date(+medianoche + minuto * 60_000), fin: new Date(+medianoche + (minuto + 30) * 60_000) } });
    const atendida = await cita(10, diego.id, "COMPLETADA");
    await cita(20, diego.id, "COMPLETADA");
    const conAdelanto = await cita(30, mateo.id, "CONFIRMADA");
    await cita(40, mateo.id, "NO_ASISTIO");
    await cita(50, mateo.id, "CANCELADA");
    await db.pagoAdelanto.create({ data: { barberiaId: barberia.id, reservaId: conAdelanto.id, montoCentavos: 1000, moneda: "BOB",
      estado: "aprobado", venceEn: new Date(Date.now() + 3_600_000), revisadoEn: new Date() } });

    // Se cobra con la caja cerrada: igual aparece en el día, marcado como sin caja.
    expect((await api("POST", `/reservas/${atendida.id}/cobro`, { barberoId: diego.id, metodo: "EFECTIVO", descuentoCentavos: 0, descuentoPor: null, usarPremio: false })).statusCode).toBe(200);
    expect((await api("POST", "/citas-rapidas", { servicioId: corte.id, barberoId: mateo.id, montoCentavos: 3000 })).statusCode).toBe(201);
    let vista = (await api("GET", "/caja")).json() as { caja: unknown; hoy: Hoy };
    expect(vista.caja).toBeNull();
    expect(vista.hoy).toMatchObject({
      servicios: 2, cobradoCentavos: 6500, efectivoCentavos: 6500, qrCentavos: 0, adelantosRecibidosCentavos: 1000,
      // La atendida sin cobrar (35) y la confirmada con 10 de adelanto (25). La que no vino y la cancelada no cuentan.
      faltaCobrarCentavos: 6000,
      sinCaja: { cobros: 2, centavos: 6500 },
    });
    expect(vista.hoy.porBarbero).toEqual([
      expect.objectContaining({ barbero: expect.objectContaining({ nombre: "Diego" }), atendidos: 1, pendientes: 1, cobradoCentavos: 3500, comisionCentavos: 1400 }),
      expect.objectContaining({ barbero: expect.objectContaining({ nombre: "Mateo" }), atendidos: 1, pendientes: 1, cobradoCentavos: 3000, comisionCentavos: 1200 }),
    ]);
    expect(vista.hoy.agenda.map((c) => c.situacion).sort()).toEqual(["cobrada", "no-vino", "por-atender", "por-cobrar", "rapida"]);
    expect(vista.hoy.agenda.find((c) => c.situacion === "rapida")).toMatchObject({ cliente: "Cliente de paso", montoCentavos: 3000 });

    // Al abrir la caja, lo cobrado hoy sin caja entra en ella.
    expect((await api("POST", "/caja/abrir", { inicialCentavos: 5000 })).statusCode).toBe(200);
    vista = (await api("GET", "/caja")).json() as { caja: { esperadoCentavos: number; cobros: number }; hoy: Hoy };
    expect(vista.caja).toMatchObject({ esperadoCentavos: 11500, cobros: 2 });
    expect(vista.hoy.sinCaja).toEqual({ cobros: 0, centavos: 0, texto: expect.any(String) });
  } finally {
    await app.close();
    await db.barberia.delete({ where: { id: barberia.id } });
    await db.$disconnect();
  }
}, 60_000);
