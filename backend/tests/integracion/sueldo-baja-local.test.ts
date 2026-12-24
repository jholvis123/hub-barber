import { randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";

import { instanteDesdeHoraLocal } from "../../src/domain/compartido/zona-horaria.js";
import { inicioPeriodoActual, inicioPeriodoSiguiente } from "../../src/domain/pagos/periodo.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;
const ZONA = "America/La_Paz";

interface Liquidacion { barbero: { id: string }; lineas: { tipo: string; nota: string; montoCentavos: number }[] }

it.skipIf(!urlPrueba)("un barbero con sueldo desactivado a mitad del periodo cobra hasta ese día y sigue en Pagos del equipo", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const origen = "https://panel.example.invalid";
  const app = await crearServidor({ logger: pino({ level: "silent" }), origenesPermitidos: [origen], verificarBaseDatos: async () => true });
  const barberia = await db.barberia.create({ data: { nombre: "Baja", slug: `baja-${randomUUID()}` } });
  try {
    await registrarModulos(app, { db, logger: pino({ level: "silent" }), cola: { encolar: async () => {}, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_PANEL_ADMIN: origen, URL_FRONTEND: "https://web.example.invalid",
        SECRETO_ENLACES: "secreto-ficticio-para-sueldo-baja" }) });
    const contrasena = "clave de prueba de sueldo";
    const a = await db.administrador.create({ data: { rol: "DUENO", barberiaId: barberia.id, correo: `${randomUUID()}@example.invalid`,
      hashContrasena: await new HasheadorScrypt().hashear(contrasena), nombre: "Dueño" } });
    const login = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1", origin: origen }, payload: { correo: a.correo, contrasena } });
    const headers = { "x-panel": "1", origin: origen, cookie: String(login.headers["set-cookie"]).split(";")[0]! };
    const api = (method: "GET" | "PATCH" | "PUT", ruta: string, payload?: object) =>
      app.inject({ method, url: `/api/admin/barberias/${barberia.id}${ruta}`, headers, ...(payload ? { payload } : {}) });

    const beto = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Beto" } });
    expect((await api("PUT", `/barberos/${beto.id}/acuerdo`, { modalidad: "sueldo", sueldoCentavos: 310_000 })).statusCode).toBe(200);
    // El acuerdo rige desde antes de este periodo.
    await db.acuerdoPago.updateMany({ where: { barberoId: beto.id }, data: { desde: new Date("2020-01-01T00:00:00Z") } });
    const sueldo = async () => {
      const equipo = (await api("GET", "/pagos")).json() as { liquidaciones: Liquidacion[] };
      return equipo.liquidaciones.find((l) => l.barbero.id === beto.id)?.lineas.find((l) => l.tipo === "sueldo") ?? null;
    };
    expect(await sueldo()).toMatchObject({ nota: "Del periodo", montoCentavos: 310_000 });

    // Se desactiva: sin cobros, igual aparece, con el sueldo hasta hoy.
    expect((await api("PATCH", `/barberos/${beto.id}`, { activo: false })).statusCode).toBe(200);
    const { inactivoDesde } = await db.barbero.findUniqueOrThrow({ where: { id: beto.id } });
    expect(inactivoDesde).toBeInstanceOf(Date);
    const ahora = new Date();
    const desde = instanteDesdeHoraLocal(inicioPeriodoActual(ahora, "mensual", ZONA), 0, ZONA);
    const hasta = instanteDesdeHoraLocal(inicioPeriodoSiguiente(desde, "mensual", ZONA), 0, ZONA);
    const esperado = Math.round((310_000 * (+inactivoDesde! - +desde)) / (+hasta - +desde));
    expect(await sueldo()).toMatchObject({ nota: "Hasta el día de su baja", montoCentavos: esperado });

    // Volver a desactivar no mueve la fecha; reactivarlo la borra.
    expect((await api("PATCH", `/barberos/${beto.id}`, { activo: false })).statusCode).toBe(200);
    expect((await db.barbero.findUniqueOrThrow({ where: { id: beto.id } })).inactivoDesde).toEqual(inactivoDesde);
    expect((await api("PATCH", `/barberos/${beto.id}`, { activo: true })).statusCode).toBe(200);
    expect((await db.barbero.findUniqueOrThrow({ where: { id: beto.id } })).inactivoDesde).toBeNull();
    expect(await sueldo()).toMatchObject({ nota: "Del periodo", montoCentavos: 310_000 });

    // Dado de baja antes de este periodo: ya no aparece.
    await db.barbero.update({ where: { id: beto.id }, data: { activo: false, inactivoDesde: new Date(+desde - 86_400_000) } });
    expect(await sueldo()).toBeNull();
  } finally {
    await app.close();
    await db.barberia.delete({ where: { id: barberia.id } });
    await db.$disconnect();
  }
}, 60_000);
