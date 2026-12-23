import { createHmac, randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it, vi } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { AJUSTES_WHATSAPP } from "../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { fechaLocal, instanteDesdeHoraLocal, sumarDias } from "../../src/domain/compartido/zona-horaria.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { CifradoTokenWhatsapp } from "../../src/infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("el barbero no viene: al cliente se le propone otro barbero y con su «sí» la cita cambia de barbero", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const logger = pino({ level: "silent" });
  const app = await crearServidor({ logger, origenesPermitidos: [], verificarBaseDatos: async () => true });
  const claves = "ef".repeat(32);
  const firma = "secreto-de-webhook-reubicacion";
  const numero = "10000094001";
  const dueno = "59170000401", diegoTel = "59170000402", cliente = "59170000403";
  const envios: { to: string; texto: string; botones: string[]; titulos: string[] }[] = [];
  const tareas: { nombre: string; datos: object; opciones?: { ejecutarEn?: Date } }[] = [];
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (recurso, opts) => {
    const u = new URL(String(recurso));
    const datos = JSON.parse(String(opts?.body ?? "{}"));
    if (u.pathname.endsWith("/messages")) {
      const botones = (datos.interactive?.action?.buttons ?? []) as { reply: { id: string; title: string } }[];
      envios.push({ to: datos.to, texto: datos.text?.body ?? datos.interactive?.body?.text ?? "",
        botones: botones.map((b) => b.reply.id), titulos: botones.map((b) => b.reply.title) });
      return Response.json({ messages: [{ id: `wamid.reub.${randomUUID()}` }] });
    }
    throw new Error(`Petición de prueba inesperada: ${u.pathname}`);
  }));
  let barberiaId: string | undefined;
  try {
    const barberia = await db.barberia.create({ data: { slug: `reubicacion-${randomUUID()}`, nombre: "Filo de prueba", whatsappDueno: `+${dueno}` } });
    barberiaId = barberia.id;
    const zona = barberia.zonaHoraria;
    const servicio = await db.servicio.create({ data: { barberiaId: barberia.id, nombre: "Corte", precioCentavos: 4000, duracionMin: 30 } });
    const diego = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Diego Rojas", whatsapp: `+${diegoTel}` } });
    const ale = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Ale Vargas" } });
    for (const b of [diego, ale]) {
      await db.barberoServicio.create({ data: { barberoId: b.id, servicioId: servicio.id } });
      await db.horarioLaboral.createMany({ data: Array.from({ length: 7 }, (_, diaSemana) => ({ barberoId: b.id, diaSemana, inicioMin: 540, finMin: 1080 })) });
    }
    const manana = sumarDias(fechaLocal(new Date(), zona), 1);
    const inicio = instanteDesdeHoraLocal(manana, 600, zona);
    const clienteFila = await db.cliente.create({ data: { barberiaId: barberia.id, telefono: `+${cliente}`, nombre: "Juan Pérez" } });
    const cita = await db.reserva.create({ data: { barberiaId: barberia.id, clienteId: clienteFila.id, barberoId: diego.id, servicioId: servicio.id,
      inicio, fin: new Date(+inicio + 30 * 60_000), precioCentavos: 4000, estado: "CONFIRMADA" } });
    await db.conexionWhatsapp.create({ data: {
      barberiaId: barberia.id, phoneNumberId: numero, wabaId: "22594", origen: "meta", verificadaEn: new Date(Date.now() - 120_000),
      numero: "+59170000400", tokenCifrado: new CifradoTokenWhatsapp(Buffer.from(claves, "hex")).cifrar("token-ficticio", `${barberia.id}:${numero}`),
      ajustes: { ...AJUSTES_WHATSAPP, chatbot: true },
    } });
    await registrarModulos(app, { db, logger, cola: { encolar: async (nombre, datos, opciones) => { tareas.push({ nombre, datos, opciones }); }, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_FRONTEND: "https://web.example.invalid", URL_PANEL_ADMIN: "https://panel.example.invalid",
        WHATSAPP_APP_SECRET: firma, WHATSAPP_TOKEN_VERIFICACION: "verificacion-ficticia", WHATSAPP_SIGNUP_APP_ID: "33594",
        WHATSAPP_SIGNUP_CLAVE: claves, SECRETO_ENLACES: "secreto-ficticio-de-reubicacion-equipo" }) });
    const entrante = (desde: string, mensaje: object) => {
      const value = { metadata: { phone_number_id: numero, display_phone_number: "59170000400" },
        messages: [{ id: `wamid.entra.${randomUUID()}`, from: desde, timestamp: `${Math.floor(Date.now() / 1000)}`, ...mensaje }] };
      const cuerpo = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "22594", changes: [{ field: "messages", value }] }] });
      return app.inject({ method: "POST", url: "/api/whatsapp/webhook", payload: cuerpo, headers: { "content-type": "application/json",
        "x-hub-signature-256": `sha256=${createHmac("sha256", firma).update(cuerpo).digest("hex")}` } });
    };
    const texto = (desde: string, body: string) => entrante(desde, { type: "text", text: { body } });
    const boton = (desde: string, id: string, title: string) => entrante(desde, { type: "interactive", interactive: { type: "button_reply", button_reply: { id, title } } });

    // El cliente y el dueño escribieron hoy: se les puede escribir sin plantilla.
    expect((await texto(cliente, "Hola")).statusCode).toBe(200);
    expect((await texto(dueno, "Hola")).statusCode).toBe(200);

    expect((await texto(diegoTel, "Mañana no trabajo")).statusCode).toBe(200);
    const opciones = envios.at(-1)!;
    expect(opciones.to).toBe(diegoTel);
    expect(opciones.texto).toMatch(/^Tienes 1 cita mañana \(.*10:00 Juan\)/);
    expect(opciones.titulos).toEqual(["Pasar a otro barbero", "Que lo vea el admin", "No, sí voy"]);

    // Ale no tiene WhatsApp: no se le puede preguntar, así que se ofrece avisar a los clientes.
    await boton(diegoTel, opciones.botones[0]!, "Pasar a otro barbero");
    const sinNadie = envios.at(-1)!;
    expect(sinNadie.texto).toMatch(/^No tengo otro barbero libre a quien preguntarle/);
    expect(sinNadie.titulos).toEqual(["Avisar a clientes", "Que lo vea el admin", "No, sí voy"]);

    await boton(diegoTel, sinNadie.botones[0]!, "Avisar a clientes");
    const motivos = envios.at(-1)!;
    expect(motivos.titulos).toEqual(["Motivos personales", "Salud", "Sin motivo"]);

    const antes = envios.length;
    await boton(diegoTel, motivos.botones[0]!, "Motivos personales");
    const nuevos = envios.slice(antes);
    const propuesta = nuevos.find((e) => e.to === cliente)!;
    expect(propuesta.texto).toContain("*Diego* no podrá atenderte");
    expect(propuesta.texto).toContain("por motivos personales");
    expect(propuesta.titulos).toEqual(["Sí, con Ale", "Otra hora", "Cancelar"]);
    expect(nuevos.find((e) => e.to === dueno)?.texto).toContain("Diego Rojas no atenderá mañana");
    expect(nuevos.find((e) => e.to === diegoTel)?.texto).toContain("le propuse a *Ale*");
    expect(tareas.some((t) => t.nombre === "reubicacion-sin-respuesta" && +t.opciones!.ejecutarEn! === +inicio - 3 * 3_600_000)).toBe(true);
    // El día de Diego quedó cerrado; la cita sigue con él hasta que el cliente decida.
    expect(await db.bloqueo.count({ where: { barberoId: diego.id } })).toBe(1);
    expect((await db.reserva.findUniqueOrThrow({ where: { id: cita.id } })).barberoId).toBe(diego.id);

    // Tocar de nuevo no le escribe otra vez al cliente.
    const n2 = envios.length;
    await boton(diegoTel, motivos.botones[0]!, "Motivos personales");
    expect(envios.slice(n2).some((e) => e.to === cliente)).toBe(false);

    await boton(cliente, propuesta.botones[0]!, "Sí, con Ale");
    expect(envios.at(-1)!.texto).toContain("Tu cita queda con *Ale*");
    const movida = await db.reserva.findUniqueOrThrow({ where: { id: cita.id } });
    expect(movida.barberoId).toBe(ale.id);
    expect(+movida.inicio).toBe(+inicio);
    expect(await db.registroAuditoria.count({ where: { barberiaId: barberia.id, accion: "reserva.reasignar" } })).toBe(1);

    // Un segundo «sí» no mueve nada.
    await boton(cliente, propuesta.botones[0]!, "Sí, con Ale");
    expect(envios.at(-1)!.texto).toContain("ya quedó resuelto");
  } finally {
    if (barberiaId) await db.barberia.delete({ where: { id: barberiaId } }).catch(() => {});
    await app.close();
    await db.$disconnect();
    vi.unstubAllGlobals();
  }
}, 60_000);
