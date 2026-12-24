import { createHmac, randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it, vi } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { AJUSTES_WHATSAPP } from "../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { TAREA_INVITAR_REDES } from "../../src/application/compartido/mensajeria/tareas-reserva.js";
import { fechaLocal, instanteDesdeHoraLocal, sumarDias } from "../../src/domain/compartido/zona-horaria.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { CifradoTokenWhatsapp } from "../../src/infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("al confirmar la cita, el bot invita a seguir las redes una sola vez cada 30 días", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const app = await crearServidor({ logger: pino({ level: "silent" }), origenesPermitidos: [], verificarBaseDatos: async () => true });
  const claves = "ef".repeat(32);
  const firma = "secreto-de-webhook-redes";
  const numero = "10000097001";
  const cliente = "59170000703";
  const envios: { to: string; texto: string; datos: Record<string, any> }[] = [];
  const tareas: { nombre: string; datos: object; opciones?: { ejecutarEn?: Date; claveUnica?: string } }[] = [];
  const manejadores = new Map<string, (datos: never) => Promise<void>>();
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (recurso, opts) => {
    const u = new URL(String(recurso));
    if (u.pathname.endsWith("/media")) return Response.json({ id: `media-${randomUUID()}` });
    const datos = JSON.parse(String(opts?.body ?? "{}"));
    if (u.pathname.endsWith("/messages")) {
      envios.push({ to: datos.to, texto: datos.text?.body ?? datos.interactive?.body?.text ?? datos.image?.caption ?? "", datos });
      return Response.json({ messages: [{ id: `wamid.redes.${randomUUID()}` }] });
    }
    throw new Error(`Petición de prueba inesperada: ${u.href}`);
  }));
  let barberiaId: string | undefined;
  try {
    const barberia = await db.barberia.create({ data: { slug: `redes-${randomUUID()}`, nombre: "Filo Redes",
      fichaBot: { redes: { instagram: "@filo.redes", tiktok: "filoredes", facebook: null } } } });
    barberiaId = barberia.id;
    const zona = barberia.zonaHoraria;
    const servicio = await db.servicio.create({ data: { barberiaId: barberia.id, nombre: "Corte", precioCentavos: 5000, duracionMin: 30 } });
    const diego = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Diego Rojas" } });
    const clienteFila = await db.cliente.create({ data: { barberiaId: barberia.id, telefono: `+${cliente}`, nombre: "Juan Pérez" } });
    const cita = async (dias: number) => {
      const inicio = instanteDesdeHoraLocal(sumarDias(fechaLocal(new Date(), zona), dias), 600, zona);
      return db.reserva.create({ data: { barberiaId: barberia.id, clienteId: clienteFila.id, barberoId: diego.id, servicioId: servicio.id,
        inicio, fin: new Date(+inicio + 30 * 60_000), precioCentavos: 5000, estado: "PENDIENTE" } });
    };
    const primera = await cita(1);
    const segunda = await cita(2);
    await db.conexionWhatsapp.create({ data: {
      barberiaId: barberia.id, phoneNumberId: numero, wabaId: "22597", origen: "meta", verificadaEn: new Date(Date.now() - 120_000),
      numero: "+59170000700", tokenCifrado: new CifradoTokenWhatsapp(Buffer.from(claves, "hex")).cifrar("token-ficticio", `${barberia.id}:${numero}`),
      ajustes: { ...AJUSTES_WHATSAPP, chatbot: true },
    } });
    await registrarModulos(app, { db, logger: pino({ level: "silent" }), cola: {
      encolar: async (nombre, datos, opciones) => { tareas.push({ nombre, datos, opciones }); },
      procesar: async (nombre, manejador) => { manejadores.set(nombre, manejador as (datos: never) => Promise<void>); },
    }, entorno: cargarEntorno({ DATABASE_URL: url.href, URL_FRONTEND: "https://web.example.invalid", URL_PANEL_ADMIN: "https://panel.example.invalid",
      WHATSAPP_APP_SECRET: firma, WHATSAPP_TOKEN_VERIFICACION: "verificacion-ficticia", WHATSAPP_SIGNUP_APP_ID: "33597",
      WHATSAPP_SIGNUP_CLAVE: claves, WHATSAPP_IA_CLAVE_MAESTRA: claves, SECRETO_ENLACES: "secreto-ficticio-de-invitacion-a-redes-local" }) });
    const entrante = (mensaje: object) => {
      const value = { metadata: { phone_number_id: numero, display_phone_number: "59170000700" },
        messages: [{ id: `wamid.entra.${randomUUID()}`, from: cliente, timestamp: `${Math.floor(Date.now() / 1000)}`, ...mensaje }] };
      const cuerpo = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "22597", changes: [{ field: "messages", value }] }] });
      return app.inject({ method: "POST", url: "/api/whatsapp/webhook", payload: cuerpo, headers: { "content-type": "application/json",
        "x-hub-signature-256": `sha256=${createHmac("sha256", firma).update(cuerpo).digest("hex")}` } });
    };
    const confirmar = (id: string) => entrante({ type: "interactive", interactive: { type: "button_reply", button_reply: { id: `confirmar:${id}`, title: "Confirmar" } } });
    const invitar = manejadores.get(TAREA_INVITAR_REDES)!;
    expect(invitar).toBeDefined();
    const correrInvitaciones = async () => {
      for (const t of tareas.splice(0).filter((t) => t.nombre === TAREA_INVITAR_REDES)) await invitar(t.datos as never);
    };

    await entrante({ type: "text", text: { body: "Hola" } });
    tareas.length = 0;
    expect((await confirmar(primera.id)).statusCode).toBe(200);
    expect(await db.reserva.findUniqueOrThrow({ where: { id: primera.id } })).toMatchObject({ estado: "CONFIRMADA" });
    const encolada = tareas.find((t) => t.nombre === TAREA_INVITAR_REDES);
    expect(encolada).toMatchObject({ datos: { barberiaId: barberia.id, reservaId: primera.id }, opciones: { claveUnica: `redes-confirmada-${primera.id}` } });
    expect(+encolada!.opciones!.ejecutarEn! - Date.now()).toBeGreaterThan(10_000);

    const n0 = envios.length;
    await correrInvitaciones();
    const invitaciones = envios.slice(n0).filter((e) => e.to === cliente);
    expect(invitaciones).toHaveLength(1);
    expect(invitaciones[0]!.texto).toContain("Juan");
    expect(invitaciones[0]!.texto).toContain("Síguenos en nuestras redes sociales");
    // La tarjeta «Síguenos en redes» va como imagen, con un botón a la página de redes de la barbería.
    const interactivo = invitaciones[0]!.datos.interactive;
    expect(interactivo).toMatchObject({ type: "cta_url", header: { type: "image", image: { id: expect.stringMatching(/^media-/) } },
      action: { name: "cta_url", parameters: { display_text: "Ver nuestras redes", url: `https://web.example.invalid/${barberia.slug}/redes` } } });
    expect((await db.cliente.findUniqueOrThrow({ where: { id: clienteFila.id } })).redesInvitadoEn).toBeInstanceOf(Date);

    // Segunda cita el mismo mes: se confirma, pero no se repite la invitación.
    await confirmar(segunda.id);
    expect(await db.reserva.findUniqueOrThrow({ where: { id: segunda.id } })).toMatchObject({ estado: "CONFIRMADA" });
    const n1 = envios.length;
    await correrInvitaciones();
    expect(envios.slice(n1).some((e) => e.texto.includes("Síguenos"))).toBe(false);

    // Pasados 30 días, vuelve a invitar.
    await db.cliente.update({ where: { id: clienteFila.id }, data: { redesInvitadoEn: new Date(Date.now() - 31 * 86_400_000) } });
    await invitar({ barberiaId: barberia.id, reservaId: segunda.id } as never);
    expect(envios.at(-1)?.texto).toContain("Síguenos");

    // Con el interruptor apagado no envía nada.
    await db.cliente.update({ where: { id: clienteFila.id }, data: { redesInvitadoEn: null } });
    await db.barberia.update({ where: { id: barberia.id }, data: { fichaBot: { redes: { instagram: "@filo.redes" }, invitarRedes: false } } });
    const n2 = envios.length;
    await invitar({ barberiaId: barberia.id, reservaId: segunda.id } as never);
    expect(envios.length).toBe(n2);
  } finally {
    if (barberiaId) await db.barberia.delete({ where: { id: barberiaId } }).catch(() => {});
    await app.close();
    await db.$disconnect();
    vi.unstubAllGlobals();
  }
}, 60_000);
