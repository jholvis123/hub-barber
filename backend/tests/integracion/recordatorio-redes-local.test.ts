import { createHmac, randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it, vi } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { BOTON_BAJA_REDES, TAREA_RECORDATORIO_REDES } from "../../src/application/bot-whatsapp/casos/recordatorio-redes.js";
import { AJUSTES_WHATSAPP } from "../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { InvitacionesRedesPrisma } from "../../src/infrastructure/persistencia/bot-whatsapp/invitaciones-redes-prisma.js";
import { CifradoTokenWhatsapp } from "../../src/infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;
const DIA = 86_400_000;

it.skipIf(!urlPrueba)("recordatorio mensual de redes: elige a quien no reservó y respeta «No recibir más»", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const app = await crearServidor({ logger: pino({ level: "silent" }), origenesPermitidos: [], verificarBaseDatos: async () => true });
  const claves = "cd".repeat(32);
  const firma = "secreto-de-webhook-recordatorio";
  const numero = "10000097101";
  const envios: { to: string; datos: Record<string, any> }[] = [];
  const manejadores = new Map<string, (datos: never) => Promise<void>>();
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (recurso, opts) => {
    const u = new URL(String(recurso));
    if (u.pathname.endsWith("/media")) return Response.json({ id: `media-${randomUUID()}` });
    if (u.pathname.endsWith("/messages")) {
      const datos = JSON.parse(String(opts?.body ?? "{}"));
      envios.push({ to: datos.to, datos });
      return Response.json({ messages: [{ id: `wamid.rec.${randomUUID()}` }] });
    }
    throw new Error(`Petición de prueba inesperada: ${u.href}`);
  }));
  let barberiaId: string | undefined;
  try {
    const barberia = await db.barberia.create({ data: { slug: `rec-${randomUUID()}`, nombre: "Filo Recordatorio",
      fichaBot: { redes: { instagram: "@filo.rec" }, recordatorioRedes: true } } });
    barberiaId = barberia.id;
    const servicio = await db.servicio.create({ data: { barberiaId: barberia.id, nombre: "Corte", precioCentavos: 5000, duracionMin: 30 } });
    const barbero = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Diego" } });
    const ahora = new Date();
    const sinCitaDesde = new Date(+ahora - 40 * DIA);
    const cliente = async (telefono: string, nombre: string, citas: { hace: number; estado: "COMPLETADA" | "CANCELADA" | "CONFIRMADA" }[], extra: object = {}) => {
      const fila = await db.cliente.create({ data: { barberiaId: barberia.id, telefono, nombre, ...extra } });
      for (const c of citas) {
        const inicio = new Date(+ahora - c.hace * DIA);
        await db.reserva.create({ data: { barberiaId: barberia.id, clienteId: fila.id, barberoId: barbero.id, servicioId: servicio.id,
          inicio, fin: new Date(+inicio + 30 * 60_000), precioCentavos: 5000, estado: c.estado } });
      }
      return fila;
    };
    await cliente("+59170000801", "Ana", [{ hace: 60, estado: "COMPLETADA" }]); // vino hace 2 meses: sí
    await cliente("+59170000802", "Beto", [{ hace: 60, estado: "COMPLETADA" }, { hace: 10, estado: "COMPLETADA" }]); // vino este mes: no
    await cliente("+59170000803", "Caro", [{ hace: 60, estado: "COMPLETADA" }, { hace: -3, estado: "CONFIRMADA" }]); // cita próxima: no
    await cliente("+59170000804", "Dani", [{ hace: 60, estado: "COMPLETADA" }, { hace: 5, estado: "CANCELADA" }]); // solo canceló: sí
    await cliente("+59170000805", "Eli", [{ hace: 60, estado: "COMPLETADA" }], { redesBajaEn: new Date() }); // pidió la baja: no
    await cliente("+59170000806", "Fede", [{ hace: 60, estado: "COMPLETADA" }], { redesInvitadoEn: new Date(+ahora - 3 * DIA) }); // invitado hace poco: no
    await cliente("+59170000807", "Gabi", []); // solo escribió, nunca vino: no
    await cliente("+59170000808", "Hugo", [{ hace: 70, estado: "CANCELADA" }]); // nunca vino: no

    const repo = new InvitacionesRedesPrisma(db);
    const filtro = { sinCitaDesde, invitadoAntesDe: new Date(+ahora - 25 * DIA) };
    expect((await repo.candidatos(barberia.id, filtro)).map((c) => c.nombre).sort()).toEqual(["Ana", "Dani"]);
    expect(await repo.contar(barberia.id, filtro)).toEqual({ destinatarios: 2, bajas: 1 });
    // Quien pidió la baja tampoco recibe la invitación tras confirmar una cita.
    expect(await repo.reclamar(barberia.id, "+59170000805", ahora, new Date(+ahora - 30 * DIA))).toBe(false);

    // «No recibir más» desde la plantilla: llega como botón con su id.
    await db.conexionWhatsapp.create({ data: {
      barberiaId: barberia.id, phoneNumberId: numero, wabaId: "22598", origen: "meta", verificadaEn: new Date(Date.now() - 120_000),
      numero: "+59170000800", tokenCifrado: new CifradoTokenWhatsapp(Buffer.from(claves, "hex")).cifrar("token-ficticio", `${barberia.id}:${numero}`),
      ajustes: { ...AJUSTES_WHATSAPP, chatbot: true, plantillas: { ...AJUSTES_WHATSAPP.plantillas, redes: "redes_mes" } },
    } });
    await registrarModulos(app, { db, logger: pino({ level: "silent" }), cola: {
      encolar: async () => {},
      procesar: async (nombre, manejador) => { manejadores.set(nombre, manejador as (datos: never) => Promise<void>); },
    }, entorno: cargarEntorno({ DATABASE_URL: url.href, URL_FRONTEND: "https://web.example.invalid", URL_PANEL_ADMIN: "https://panel.example.invalid",
      WHATSAPP_APP_SECRET: firma, WHATSAPP_TOKEN_VERIFICACION: "verificacion-ficticia", WHATSAPP_SIGNUP_APP_ID: "33598",
      WHATSAPP_SIGNUP_CLAVE: claves, WHATSAPP_IA_CLAVE_MAESTRA: claves, SECRETO_ENLACES: "secreto-ficticio-del-recordatorio-de-redes-local" }) });
    expect(manejadores.has(TAREA_RECORDATORIO_REDES)).toBe(true);
    const value = { metadata: { phone_number_id: numero, display_phone_number: "59170000800" }, messages: [{
      id: `wamid.baja.${randomUUID()}`, from: "59170000801", timestamp: `${Math.floor(Date.now() / 1000)}`,
      type: "button", button: { payload: BOTON_BAJA_REDES, text: "No recibir más" } }] };
    const cuerpo = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "22598", changes: [{ field: "messages", value }] }] });
    const respuesta = await app.inject({ method: "POST", url: "/api/whatsapp/webhook", payload: cuerpo, headers: { "content-type": "application/json",
      "x-hub-signature-256": `sha256=${createHmac("sha256", firma).update(cuerpo).digest("hex")}` } });
    expect(respuesta.statusCode).toBe(200);
    await vi.waitFor(async () => {
      expect((await db.cliente.findUniqueOrThrow({ where: { barberiaId_telefono: { barberiaId: barberia.id, telefono: "+59170000801" } } })).redesBajaEn)
        .toBeInstanceOf(Date);
    });
    await vi.waitFor(() => expect(envios.find((e) => e.to === "59170000801")?.datos.text?.body).toContain("no te enviaremos más"));
    expect((await repo.candidatos(barberia.id, filtro)).map((c) => c.nombre)).toEqual(["Dani"]);
  } finally {
    if (barberiaId) await db.barberia.delete({ where: { id: barberiaId } }).catch(() => {});
    await app.close();
    await db.$disconnect();
    vi.unstubAllGlobals();
  }
}, 60_000);
