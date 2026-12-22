import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pino from "pino";
import { expect, it } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { MODELOS_IA } from "../../src/application/bot-whatsapp/puertos/configuracion-ia.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { CifradoTokenWhatsapp } from "../../src/infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";

const migracion = "20270104100000_credenciales_ia_multiproveedor";
const backend = fileURLToPath(new URL("../../", import.meta.url));
const urlPrueba = process.env.BARBERHUB_TEST_IA_MIGRACION_DATABASE_URL;

it.skipIf(!urlPrueba)("aplica la migración 26 sobre BYOK antiguo y recupera el GET sin perder credenciales ni consumo", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !/^\/barberhub_wa_test_ia_migracion_[a-z0-9_]+$/.test(url.pathname) || url.search) {
    throw new Error("La regresión exige una base local y vacía con nombre barberhub_wa_test_ia_migracion_…");
  }
  const db = crearBaseDatos(url.href);
  const origen = "https://panel.example.invalid";
  const logs: string[] = [];
  const logger = pino({ level: "error" }, { write: (linea) => { logs.push(linea); } });
  const app = await crearServidor({ logger, origenesPermitidos: [origen], verificarBaseDatos: async () => true });
  const temporal = mkdtempSync(join(tmpdir(), "barberhub-ia-migracion-"));
  const proveedores = ["gemini", "openai", "deepseek"] as const;
  const maestra = randomBytes(32);
  const cifrador = new CifradoTokenWhatsapp(maestra);
  const rutaPrisma = dirname(createRequire(import.meta.url).resolve("prisma/package.json"));
  const ejecutarPrisma = (...args: string[]) =>
    execFileSync(process.execPath, [join(rutaPrisma, "build/index.js"), "migrate", "deploy", ...args],
      { cwd: backend, env: { ...process.env, DATABASE_URL: url.href }, encoding: "utf8", timeout: 35_000 });
  try {
    const [estado] = await db.$queryRaw<{ tablas: number }[]>`
      SELECT count(*)::int AS tablas FROM pg_tables WHERE schemaname = 'public'`;
    expect(estado?.tablas, "Crear una base vacía nueva para cada ejecución").toBe(0);

    const origenMigraciones = join(backend, "prisma", "migraciones");
    const historicas = join(temporal, "anteriores");
    mkdirSync(historicas);
    for (const entrada of readdirSync(origenMigraciones, { withFileTypes: true })) {
      if (entrada.name < migracion || entrada.name === "migration_lock.toml") {
        cpSync(join(origenMigraciones, entrada.name), join(historicas, entrada.name), { recursive: true });
      }
    }
    const config = join(temporal, "prisma.config.mjs");
    writeFileSync(config, `export default ${JSON.stringify({
      schema: join(backend, "prisma/schema.prisma"), migrations: { path: historicas }, datasource: { url: url.href },
    })};`);
    expect(ejecutarPrisma("--config", config)).toContain("25 migrations found");
    expect(ejecutarPrisma("--config", config)).toContain("No pending migrations to apply.");

    const fixtures = [];
    for (const proveedor of proveedores) {
      const clave = `clave-privada-ficticia-${proveedor}`;
      const b = await db.barberia.create({ data: { nombre: "Barbería ficticia", slug: `migracion-${proveedor}` } });
      const cifrada = cifrador.cifrar(clave, `ia-whatsapp:${b.id}:${proveedor}:${MODELOS_IA[proveedor]}`);
      await db.$executeRaw`INSERT INTO configuraciones_ia_whatsapp
        (barberia_id, proveedor, version, activa, clave_cifrada, verificada, datos_reales, ultima_prueba, bloqueo_hasta)
        VALUES (${b.id}::uuid, ${proveedor}, 7, true, ${cifrada}, true, true, '2026-12-21 12:00', '2026-12-21 12:01')`;
      await db.$executeRaw`INSERT INTO consumo_ia_whatsapp (barberia_id, dia, proveedor, solicitudes, entrada)
        VALUES (${b.id}::uuid, (now() AT TIME ZONE 'UTC')::date, ${proveedor}, 3, 42)`;
      fixtures.push({ id: b.id, proveedor, clave, cifrada });
    }

    const entorno = cargarEntorno({
      NODE_ENV: "test", DATABASE_URL: url.href, URL_PANEL_ADMIN: origen, URL_FRONTEND: "https://web.example.invalid",
      SECRETO_ENLACES: "secreto-exclusivo-de-prueba-local", WHATSAPP_IA_CLAVE_MAESTRA: maestra.toString("hex"), WHATSAPP_IA_DATOS_REALES: "true",
    });
    await registrarModulos(app, { db, logger, entorno, cola: { encolar: async () => {}, procesar: async () => {} } });
    const correo = "administrador-migracion@example.invalid";
    const contrasena = "contraseña ficticia para migración";
    await db.administrador.create({ data: { correo, nombre: "Superadmin ficticio", rol: "SUPERADMIN",
      hashContrasena: await new HasheadorScrypt().hashear(contrasena) } });
    const login = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1" }, payload: { correo, contrasena } });
    expect(login.statusCode, login.body).toBe(200);
    const consultar = (id: string) => app.inject({ url: `/api/admin/barberias/${id}/whatsapp/ia`, headers: {
      "x-panel": "1", origin: origen, cookie: String(login.headers["set-cookie"]).split(";")[0]!,
      "request-id": "identificador-enviado-por-cliente",
    } });

    const antes = await consultar(fixtures[0]!.id);
    expect(antes.statusCode).toBe(500);
    expect(antes.json()).toEqual({ error: { codigo: "ERROR_INTERNO", mensaje: "Error interno del servidor" } });
    const requestId = antes.headers["x-request-id"];
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/i);
    const registro = logs.at(-1)!;
    expect(JSON.parse(registro)).toMatchObject({
      requestId, ruta: "/api/admin/barberias/:barberiaId/whatsapp/ia",
      excepcion: { tipo: "PrismaClientKnownRequestError", codigo: "P2022",
        mensaje: "Falta una columna del esquema esperado de PostgreSQL.", stack: expect.stringContaining("    at ") },
    });
    for (const dato of [correo, contrasena, fixtures[0]!.id, fixtures[0]!.cifrada, "identificador-enviado-por-cliente"]) {
      expect(registro).not.toContain(dato);
    }

    const desplegada = ejecutarPrisma();
    expect(desplegada).toContain(`Applying migration \`${migracion}\``);
    expect(ejecutarPrisma()).toContain("No pending migrations to apply.");
    for (const { id, proveedor, clave, cifrada } of fixtures) {
      const despues = await consultar(id);
      expect(despues.statusCode, despues.body).toBe(200);
      expect(despues.headers["cache-control"]).toBe("no-store");
      expect(despues.json()).toMatchObject({
        configuracion: { proveedor, version: 7, activa: true, modelo: MODELOS_IA[proveedor],
          credencial: "verificada", datosReales: true, impedimento: null },
        consumo: { modelos: [{ proveedor, modelo: null, origen: "historico", solicitudes: 3, entrada: 42 }] },
      });
      expect(despues.json().configuracion.proveedores).toHaveLength(8);
      expect(despues.body).not.toContain(clave);
      expect(despues.body).not.toContain(cifrada);
      expect(despues.body).not.toContain("claveCifrada");
      const credencial = await db.credencialIaWhatsapp.findUniqueOrThrow({ where: { barberiaId_proveedor: { barberiaId: id, proveedor } } });
      expect(credencial).toMatchObject({ claveCifrada: cifrada, verificada: true, datosReales: true, ultimaPrueba: expect.any(Date), bloqueoHasta: expect.any(Date) });
      expect(await db.configuracionIaWhatsapp.findUnique({ where: { barberiaId: id } }))
        .toMatchObject({ proveedor, modeloActivo: MODELOS_IA[proveedor] });
    }
  } finally {
    await app.close();
    await db.$disconnect();
    rmSync(temporal, { recursive: true, force: true });
  }
}, 90_000);
