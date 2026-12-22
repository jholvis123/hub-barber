import { createHmac, randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it, vi } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { AJUSTES_WHATSAPP } from "../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { leerFicha } from "../../src/domain/guion-bot/ficha-bot.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { CifradoTokenWhatsapp } from "../../src/infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("lo que el bot no entiende se le pregunta al dueño y su respuesta llega al cliente y se aprende", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const logger = pino({ level: "silent" });
  const app = await crearServidor({ logger, origenesPermitidos: [], verificarBaseDatos: async () => true });
  const claves = "cd".repeat(32);
  const firma = "secreto-de-webhook-consultas";
  const numero = "10000093001";
  const dueno = "59170000301", cliente = "59170000302", otroCliente = "59170000303";
  const envios: { to: string; texto: string; id: string; botones: string[]; contexto?: string }[] = [];
  const tareas: { nombre: string; datos: object }[] = [];
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (recurso, opts) => {
    const u = new URL(String(recurso));
    const datos = JSON.parse(String(opts?.body ?? "{}"));
    if (u.pathname.endsWith("/messages")) {
      const id = `wamid.consulta.${envios.length}`;
      envios.push({ to: datos.to, id, texto: datos.text?.body ?? datos.interactive?.body?.text ?? "",
        botones: (datos.interactive?.action?.buttons ?? []).map((b: { reply: { id: string } }) => b.reply.id) });
      return Response.json({ messages: [{ id }] });
    }
    throw new Error(`Petición de prueba inesperada: ${u.pathname}`);
  }));
  let barberiaId: string | undefined;
  try {
    const barberia = await db.barberia.create({ data: { slug: `consultas-${randomUUID()}`, nombre: "Filo de prueba", whatsappDueno: `+${dueno}` } });
    barberiaId = barberia.id;
    await db.conexionWhatsapp.create({ data: {
      barberiaId: barberia.id, phoneNumberId: numero, wabaId: "22593", origen: "meta", verificadaEn: new Date(Date.now() - 120_000),
      numero: "+59170000300", tokenCifrado: new CifradoTokenWhatsapp(Buffer.from(claves, "hex")).cifrar("token-ficticio", `${barberia.id}:${numero}`),
      ajustes: { ...AJUSTES_WHATSAPP, chatbot: true },
    } });
    await registrarModulos(app, { db, logger, cola: { encolar: async (nombre, datos) => { tareas.push({ nombre, datos }); }, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_FRONTEND: "https://web.example.invalid", URL_PANEL_ADMIN: "https://panel.example.invalid",
        WHATSAPP_APP_SECRET: firma, WHATSAPP_TOKEN_VERIFICACION: "verificacion-ficticia", WHATSAPP_SIGNUP_APP_ID: "33593",
        WHATSAPP_SIGNUP_CLAVE: claves, SECRETO_ENLACES: "secreto-ficticio-de-consultas-al-equipo" }) });
    let n = 0;
    const entrante = (desde: string, mensaje: object) => {
      const value = { metadata: { phone_number_id: numero, display_phone_number: "59170000300" },
        messages: [{ id: `wamid.entra.${n++}`, from: desde, timestamp: `${Math.floor(Date.now() / 1000)}`, ...mensaje }] };
      const cuerpo = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "22593", changes: [{ field: "messages", value }] }] });
      return app.inject({ method: "POST", url: "/api/whatsapp/webhook", payload: cuerpo, headers: { "content-type": "application/json",
        "x-hub-signature-256": `sha256=${createHmac("sha256", firma).update(cuerpo).digest("hex")}` } });
    };
    const texto = (desde: string, body: string, citaId?: string) => entrante(desde, { type: "text", text: { body }, ...(citaId && { context: { id: citaId } }) });
    const boton = (desde: string, id: string, title: string) => entrante(desde, { type: "interactive", interactive: { type: "button_reply", button_reply: { id, title } } });

    // El dueño ya le escribió al bot hoy: se le puede escribir sin plantilla.
    expect((await texto(dueno, "Hola")).statusCode).toBe(200);
    const antes = envios.length;

    expect((await texto(cliente, "Hola, se puede pagar en dólares?")).statusCode).toBe(200);
    const nuevos = envios.slice(antes);
    const aviso = nuevos.find((e) => e.to === dueno)!;
    expect(aviso.texto).toContain("Consulta #1 de un cliente");
    expect(aviso.texto).toContain("se puede pagar en dólares");
    expect(aviso.botones.map((b) => b.split(":")[1])).toEqual(["si", "no", "yo"]);
    expect(nuevos.find((e) => e.to === cliente)?.texto).toContain("Lo consulto con el equipo de *Filo de prueba*");
    expect(tareas.some((t) => t.nombre === "consulta-equipo-demora")).toBe(true);

    // El dueño responde citando el aviso.
    const n1 = envios.length;
    expect((await texto(dueno, "Solo bolivianos, por ahora.", aviso.id)).statusCode).toBe(200);
    const respuesta = envios.slice(n1);
    expect(respuesta.find((e) => e.to === cliente)?.texto).toBe("Te respondo de parte del equipo de *Filo de prueba*:\n\n«Solo bolivianos, por ahora.»");
    const pregunta = respuesta.find((e) => e.to === dueno)!;
    expect(pregunta.texto).toContain("¿Guardo esta respuesta");
    const consulta = await db.consultaEquipo.findFirstOrThrow({ where: { barberiaId: barberia.id } });
    expect(consulta).toMatchObject({ numero: 1, estado: "respondida", respuesta: "Solo bolivianos, por ahora.", waAviso: aviso.id, cliente: `+${cliente}` });

    // Guardar: queda como pregunta propia y el siguiente cliente recibe la respuesta al instante, sin molestar al dueño.
    await boton(dueno, pregunta.botones[0]!, "Guardar respuesta");
    expect(envios.at(-1)!.texto).toContain("Guardada en *Preguntas propias*");
    const ficha = leerFicha((await db.barberia.findUniqueOrThrow({ where: { id: barberia.id } })).fichaBot);
    expect(ficha.preguntas).toEqual([{ pregunta: "se puede pagar en dolares", frases: [], respuesta: "Solo bolivianos, por ahora." }]);
    const n2 = envios.length;
    await texto(otroCliente, "buenas, se puede pagar en dolares?");
    const otro = envios.slice(n2);
    expect(otro.map((e) => e.to)).toEqual([otroCliente]);
    expect(otro[0]!.texto).toBe("Solo bolivianos, por ahora.");
    expect(await db.consultaEquipo.count({ where: { barberiaId: barberia.id } })).toBe(1);
  } finally {
    vi.unstubAllGlobals();
    if (barberiaId) await db.barberia.delete({ where: { id: barberiaId } }).catch(() => {});
    await app.close();
    await db.$disconnect();
  }
}, 60_000);
