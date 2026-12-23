import { createHmac, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import pino from "pino";
import { expect, it, vi } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { AJUSTES_WHATSAPP } from "../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { MODELOS_IA } from "../../src/application/bot-whatsapp/puertos/configuracion-ia.js";
import { fechaLocal, instanteDesdeHoraLocal, sumarDias } from "../../src/domain/compartido/zona-horaria.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { CifradoTokenWhatsapp } from "../../src/infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("el barbero no viene y elige a quién pasar sus citas: el elegido acepta, el cliente acepta y la cita cambia", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const logger = pino({ level: "silent" });
  const app = await crearServidor({ logger, origenesPermitidos: [], verificarBaseDatos: async () => true });
  const claves = "ab".repeat(32);
  const firma = "secreto-de-webhook-traspaso";
  const numero = "10000095001";
  const dueno = "59170000501", diegoTel = "59170000502", cliente = "59170000503", aleTel = "59170000504";
  const envios: { id: string; to: string; texto: string; botones: string[]; titulos: string[]; plantilla?: string }[] = [];
  const tareas: { nombre: string; datos: object; opciones?: { ejecutarEn?: Date } }[] = [];
  const mediaId = "10000095231";
  const claveVoz = "groq-ficticio-traspaso-equipo";
  const ogg = execFileSync(ffmpeg.path, ["-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
    "-t", "1", "-ac", "1", "-c:a", "libopus", "-f", "ogg", "pipe:1"]);
  let audios = 0;
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (recurso, opts) => {
    const u = new URL(String(recurso));
    if (u.pathname.endsWith(`/${mediaId}`)) {
      return Response.json({ id: mediaId, url: "https://lookaside.fbsbx.com/voz", mime_type: "audio/ogg", file_size: ogg.length });
    }
    if (u.href === "https://lookaside.fbsbx.com/voz") return new Response(new Uint8Array(ogg), { headers: { "content-type": "audio/ogg" } });
    if (u.href === "https://api.groq.com/openai/v1/audio/transcriptions") {
      expect(new Headers(opts?.headers).get("authorization")).toBe(`Bearer ${claveVoz}`);
      audios++;
      return Response.json({ text: "Sí." });
    }
    const datos = JSON.parse(String(opts?.body ?? "{}"));
    if (u.pathname.endsWith("/messages")) {
      const botones = ((datos.interactive?.action?.buttons ?? []) as { reply: { id: string; title: string } }[]).map((b) => b.reply)
        .concat(((datos.interactive?.action?.sections ?? []) as { rows: { id: string; title: string }[] }[]).flatMap((x) => x.rows));
      const id = `wamid.trasp.${randomUUID()}`;
      envios.push({ id, to: datos.to, texto: datos.text?.body ?? datos.interactive?.body?.text
        ?? datos.template?.components?.[0]?.parameters?.map((p: { text: string }) => p.text).join(" · ") ?? "",
        botones: botones.map((b) => b.id), titulos: botones.map((b) => b.title), plantilla: datos.template?.name });
      return Response.json({ messages: [{ id }] });
    }
    throw new Error(`Petición de prueba inesperada: ${u.pathname}`);
  }));
  let barberiaId: string | undefined;
  try {
    const barberia = await db.barberia.create({ data: { slug: `traspaso-${randomUUID()}`, nombre: "Filo de prueba", whatsappDueno: `+${dueno}` } });
    barberiaId = barberia.id;
    const zona = barberia.zonaHoraria;
    const servicio = await db.servicio.create({ data: { barberiaId: barberia.id, nombre: "Corte", precioCentavos: 4000, duracionMin: 30 } });
    const diego = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Diego Rojas", whatsapp: `+${diegoTel}` } });
    const ale = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Ale Vargas", whatsapp: `+${aleTel}` } });
    await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Dueño de prueba", whatsapp: `+${dueno}` } });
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
      barberiaId: barberia.id, phoneNumberId: numero, wabaId: "22595", origen: "meta", verificadaEn: new Date(Date.now() - 120_000),
      numero: "+59170000500", tokenCifrado: new CifradoTokenWhatsapp(Buffer.from(claves, "hex")).cifrar("token-ficticio", `${barberia.id}:${numero}`),
      ajustes: { ...AJUSTES_WHATSAPP, chatbot: true, transcribirVoz: true,
        plantillas: { ...AJUSTES_WHATSAPP.plantillas, equipo: "aviso_equipo_prueba" } },
    } });
    await db.configuracionIaWhatsapp.create({ data: { barberiaId: barberia.id, credenciales: { create: {
      proveedor: "groq", modelo: MODELOS_IA.groq, verificada: true, vozAutorizada: true,
      claveCifrada: new CifradoTokenWhatsapp(Buffer.from(claves, "hex")).cifrar(claveVoz, `ia-whatsapp:${barberia.id}:groq:${MODELOS_IA.groq}`),
    } } } });
    await registrarModulos(app, { db, logger, cola: { encolar: async (nombre, datos, opciones) => { tareas.push({ nombre, datos, opciones }); }, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_FRONTEND: "https://web.example.invalid", URL_PANEL_ADMIN: "https://panel.example.invalid",
        WHATSAPP_APP_SECRET: firma, WHATSAPP_TOKEN_VERIFICACION: "verificacion-ficticia", WHATSAPP_SIGNUP_APP_ID: "33595",
        WHATSAPP_SIGNUP_CLAVE: claves, WHATSAPP_IA_CLAVE_MAESTRA: claves, WHATSAPP_IA_DATOS_REALES: "true",
        WHATSAPP_PLANTILLA_EQUIPO: "aviso_equipo_prueba", SECRETO_ENLACES: "secreto-ficticio-de-traspaso-equipo" }) });
    const entrante = (desde: string, mensaje: object) => {
      const value = { metadata: { phone_number_id: numero, display_phone_number: "59170000500" },
        messages: [{ id: `wamid.entra.${randomUUID()}`, from: desde, timestamp: `${Math.floor(Date.now() / 1000)}`, ...mensaje }] };
      const cuerpo = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "22595", changes: [{ field: "messages", value }] }] });
      return app.inject({ method: "POST", url: "/api/whatsapp/webhook", payload: cuerpo, headers: { "content-type": "application/json",
        "x-hub-signature-256": `sha256=${createHmac("sha256", firma).update(cuerpo).digest("hex")}` } });
    };
    const texto = (desde: string, body: string) => entrante(desde, { type: "text", text: { body } });
    const boton = (desde: string, id: string, title: string) => entrante(desde, { type: "interactive", interactive: { type: "button_reply", button_reply: { id, title } } });

    // El cliente y el dueño tienen ventana abierta; Ale recibe el primer aviso por plantilla.
    expect((await texto(cliente, "Hola")).statusCode).toBe(200);
    expect((await texto(dueno, "Hola")).statusCode).toBe(200);
    await texto(dueno, "Mis citas de mañana");
    expect(envios.at(-1)?.texto).toBe("No tienes citas mañana.");
    await texto(dueno, "¿Qué citas de toda la barbería hay mañana?");
    expect(envios.at(-1)?.texto).toContain("10:00 · Corte · Juan · Diego Rojas");

    expect((await texto(diegoTel, "Mañana no trabajo")).statusCode).toBe(200);
    const opciones = envios.at(-1)!;
    expect(opciones.titulos).toEqual(["Pasar a otro barbero", "Que lo vea el admin", "No, sí voy"]);

    await boton(diegoTel, opciones.botones[0]!, "Pasar a otro barbero");
    const lista = envios.at(-1)!;
    expect(lista.texto).toMatch(/^¿A qué barbero le paso tu cita de mañana/);
    expect(lista.titulos).toEqual(["Ale Vargas", "Que el sistema elija"]);

    await boton(diegoTel, lista.botones[0]!, "Ale Vargas");
    const motivos = envios.at(-1)!;
    expect(motivos.titulos).toEqual(["Motivos personales", "Salud", "Sin motivo"]);

    const n1 = envios.length;
    await boton(diegoTel, motivos.botones[1]!, "Salud");
    const plantilla = envios.slice(n1).find((e) => e.to === aleTel)!;
    expect(plantilla).toMatchObject({ plantilla: "aviso_equipo_prueba", texto: expect.stringContaining("«ver solicitud»"), botones: [] });
    expect(envios.slice(n1).find((e) => e.to === diegoTel)?.texto).toContain("Le pregunté a *Ale*");
    expect(envios.slice(n1).some((e) => e.to === cliente)).toBe(false);
    expect(await db.bloqueo.count({ where: { barberoId: diego.id } })).toBe(1);
    expect(tareas.some((t) => t.nombre === "traspaso-sin-respuesta")).toBe(true);

    const antesAgenda = envios.length;
    await texto(aleTel, "¿Qué citas de todos hay hoy, mañana y pasado mañana?");
    expect(envios.slice(antesAgenda)).toEqual([expect.objectContaining({ to: aleTel,
      texto: expect.stringMatching(/Tus citas:[\s\S]*Hoy[\s\S]*Mañana[\s\S]*sin citas/) })]);
    expect(envios.at(-1)?.texto).not.toContain("Juan");
    expect(envios.at(-1)?.texto).toContain("Solo puedo mostrarte *tus* citas y horarios");
    expect(await db.traspasoCitas.findFirst({ where: { barberiaId: barberia.id } })).toMatchObject({ estado: "pendiente" });

    await texto(aleTel, "Ver solicitud");
    const pregunta = envios.at(-1)!;
    expect(pregunta.texto).toContain("*Diego Rojas* no va a trabajar mañana");
    expect(pregunta.texto).toContain("10:00 · Corte · Juan");
    expect(pregunta.titulos).toEqual(["Sí, las tomo", "No puedo"]);
    const n2 = envios.length;
    await entrante(aleTel, { type: "audio", audio: { id: mediaId, voice: true }, context: { id: pregunta.id } });
    expect(audios).toBe(1);
    const tras = envios.slice(n2);
    const propuesta = tras.find((e) => e.to === cliente)!;
    expect(propuesta.texto).toContain("por motivos de salud");
    expect(propuesta.titulos).toEqual(["Sí, con Ale", "Otra hora", "Cancelar"]);
    expect(tras.find((e) => e.to === diegoTel)?.texto).toMatch(/^✅ \*Ale\* aceptó tomar tus citas\./);
    expect(tras.find((e) => e.to === aleTel)?.texto).toContain("¡Gracias, Ale!");
    // El día no se cerró dos veces.
    expect(await db.bloqueo.count({ where: { barberoId: diego.id } })).toBe(1);

    await texto(aleTel, "Pasado mañana no trabajo");
    expect(envios.at(-1)?.texto).toContain("¿Cierro tu agenda");
    await texto(aleTel, "Sí, acepto");
    expect(envios.at(-1)?.texto).toContain("Cerré tu agenda");
    expect(await db.bloqueo.count({ where: { barberoId: ale.id } })).toBe(1);

    await boton(cliente, propuesta.botones[0]!, "Sí, con Ale");
    const movida = await db.reserva.findUniqueOrThrow({ where: { id: cita.id } });
    expect(movida.barberoId).toBe(ale.id);
    expect(+movida.inicio).toBe(+inicio);
    expect(envios.some((e) => e.to === aleTel && e.texto.includes("Nueva cita para ti"))).toBe(true);
  } finally {
    if (barberiaId) await db.barberia.delete({ where: { id: barberiaId } }).catch(() => {});
    await app.close();
    await db.$disconnect();
    vi.unstubAllGlobals();
  }
}, 60_000);
