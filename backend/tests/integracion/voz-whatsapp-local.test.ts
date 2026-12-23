import { execFileSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import pino from "pino";
import { expect, it, vi } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { AJUSTES_WHATSAPP } from "../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { MODELOS_IA } from "../../src/application/bot-whatsapp/puertos/configuracion-ia.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { CifradoTokenWhatsapp } from "../../src/infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("recibe voz en el webhook firmado, usa solo BYOK autorizado y conserva el hilo de texto", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const origen = "https://panel.example.invalid";
  const logger = pino({ level: "silent" });
  const app = await crearServidor({ logger, origenesPermitidos: [origen], verificarBaseDatos: async () => true });
  const appSecret = "firma-ficticia-de-audio-local";
  const claveMaestra = "fc".repeat(32);
  const claveGroq = "credencial-groq-ficticia-de-audio";
  const mediaId = "990000000120";
  const wabaId = "99000000510";
  const numeros = ["990000000030", "990000000031"];
  const cliente = "59170000020";
  const ogg = execFileSync(ffmpeg.path, ["-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
    "-t", "1", "-ac", "1", "-c:a", "libopus", "-f", "ogg", "pipe:1"]);
  const salidas: string[] = [];
  let botones: string[] = [];
  let transcripcion = "¿Cuánto sale?";
  const mediaConsultada: string[] = [];
  const transcripciones: { modelo: FormDataEntryValue | null; lenguaje: FormDataEntryValue | null; temperature: FormDataEntryValue | null }[] = [];
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (entrada, init) => {
    const url = new URL(String(entrada));
    if (url.hostname === "graph.facebook.com" && url.pathname.endsWith("/messages")) {
      const payload = JSON.parse(String(init?.body));
      salidas.push(payload.text?.body ?? payload.interactive?.body?.text);
      botones = (payload.interactive?.action?.buttons ?? []).map((b: { reply: { id: string } }) => b.reply.id);
      return Response.json({ messages: [{ id: `wamid.salida.${randomUUID()}` }] });
    }
    if (url.hostname === "graph.facebook.com" && url.pathname.endsWith(`/${mediaId}`)) {
      mediaConsultada.push(url.searchParams.get("phone_number_id") ?? "");
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer meta-ficticio-0");
      return Response.json({ id: mediaId, url: "https://lookaside.fbsbx.com/nota", mime_type: "audio/ogg; codecs=opus", file_size: String(ogg.length) });
    }
    if (url.origin === "https://lookaside.fbsbx.com" && url.pathname === "/nota") {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer meta-ficticio-0");
      return new Response(new Uint8Array(ogg), { headers: { "content-type": "application/octet-stream" } });
    }
    if (url.href === "https://api.groq.com/openai/v1/audio/transcriptions") {
      expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${claveGroq}`);
      const form = init?.body as FormData;
      expect(form.get("file")).toBeInstanceOf(Blob);
      transcripciones.push({ modelo: form.get("model"), lenguaje: form.get("language"), temperature: form.get("temperature") });
      if (transcripciones.length === 2) return new Response(null, { status: 429 });
      return Response.json({ text: transcripcion });
    }
    throw new Error("Petición externa inesperada en integración de voz.");
  }));
  const ids: string[] = [];
  let administradorId: string | undefined;
  try {
    await registrarModulos(app, {
      logger, db, cola: { encolar: async () => {}, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_PANEL_ADMIN: origen, URL_FRONTEND: "https://web.example.invalid",
        SECRETO_ENLACES: "secreto-ficticio-local-para-pruebas", WHATSAPP_IA_DATOS_REALES: "true", WHATSAPP_IA_CLAVE_MAESTRA: claveMaestra,
        WHATSAPP_APP_SECRET: appSecret, WHATSAPP_TOKEN_VERIFICACION: "verificacion-ficticia" }),
    });
    for (const [i, phoneNumberId] of numeros.entries()) {
      const b = await db.barberia.create({ data: { nombre: `Barbería Voz ${i}`, slug: `voz-${randomUUID()}` } });
      ids.push(b.id);
      vi.stubEnv(`WHATSAPP_CONN_${phoneNumberId}`, `meta-ficticio-${i}`);
      await db.conexionWhatsapp.create({ data: { barberiaId: b.id, phoneNumberId, wabaId, numero: `+5917000003${i}`,
        verificadaEn: new Date(), ajustes: { ...AJUSTES_WHATSAPP, chatbot: true, transcribirVoz: true } } });
      const cifrado = new CifradoTokenWhatsapp(Buffer.from(claveMaestra, "hex"));
      await db.configuracionIaWhatsapp.create({ data: { barberiaId: b.id, audiosDia: 1, solicitudesDia: 0, tokensDia: 0,
        credenciales: { create: { proveedor: "groq", verificada: true, modelo: MODELOS_IA.groq,
          claveCifrada: cifrado.cifrar(i === 0 ? claveGroq : `${claveGroq}-otra`, `ia-whatsapp:${b.id}:groq:${MODELOS_IA.groq}`) } } } });
    }
    const [a, b] = ids as [string, string];
    await db.servicio.createMany({ data: [
      { barberiaId: a, nombre: "Corte Ficticio", precioCentavos: 4700, duracionMin: 30 },
      { barberiaId: a, nombre: "Barba Ficticia", precioCentavos: 2800, duracionMin: 20 },
    ] });
    const correo = `${randomUUID()}@example.invalid`;
    const contrasena = "prueba local de voz";
    const admin = await db.administrador.create({ data: { correo, nombre: "Prueba", rol: "SUPERADMIN",
      hashContrasena: await new HasheadorScrypt().hashear(contrasena) } });
    administradorId = admin.id;
    const login = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1" }, payload: { correo, contrasena } });
    expect(login.statusCode).toBe(200);
    const headers = { "x-panel": "1", origin: origen, cookie: String(login.headers["set-cookie"]).split(";")[0]! };
    const ruta = `/api/admin/barberias/${a}/whatsapp/ia`;
    const aprobar = (privacidadConfirmada?: boolean) => app.inject({ method: "POST", url: `${ruta}/aprobar-voz`, headers,
      payload: { version: 0, aprobar: true, privacidadConfirmada } });
    expect((await aprobar()).statusCode).toBe(400);
    expect((await aprobar(true)).json()).toMatchObject({ configuracion: { vozAutorizada: true, proveedor: "reglas", activa: false } });

    const enviar = async (i: number, contenido: object, id = `wamid.entrada.${randomUUID()}`, firmar = true) => {
      const payload = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: wabaId, changes: [{
        field: "messages", value: { metadata: { phone_number_id: numeros[i] }, messages: [
          { from: cliente, id, timestamp: String(Math.floor(Date.now() / 1000)), ...contenido },
        ] },
      }] }] });
      return app.inject({ method: "POST", url: "/api/whatsapp/webhook", payload,
        headers: { "content-type": "application/json",
          "x-hub-signature-256": `sha256=${createHmac("sha256", firmar ? appSecret : "incorrecta").update(payload).digest("hex")}` } });
    };
    const nota = { type: "audio", audio: { id: mediaId, voice: true, url: "https://example.invalid/no-usar" } };
    expect((await enviar(0, nota, undefined, false)).statusCode).toBe(401);
    await enviar(1, nota);
    expect(salidas.at(-1)).toContain("Por ahora no puedo escuchar notas de voz");
    expect(mediaConsultada).toEqual([]);
    await enviar(0, { type: "text", text: { body: "¿Cuánto cuesta el Corte Ficticio?" } });
    expect(salidas.at(-1)).toContain("Corte Ficticio");
    const idNota = `wamid.voz.${randomUUID()}`;
    expect((await enviar(0, nota, idNota)).statusCode).toBe(200);
    const diagnostico = await app.inject({ url: ruta, headers });
    expect(salidas.at(-1), JSON.stringify({ consultasMeta: mediaConsultada, llamadasGroq: transcripciones.length,
      errores: diagnostico.json().consumo?.rendimiento?.erroresIa })).toMatch(/Corte Ficticio.*47/);
    await enviar(0, nota, idNota);
    expect(transcripciones).toEqual([{ modelo: "whisper-large-v3-turbo", lenguaje: "es", temperature: "0" }]);
    await enviar(0, nota);
    expect(salidas.at(-1)).toContain("Se alcanzó el límite de audios");
    expect(mediaConsultada).toEqual([numeros[0]]);
    expect(await db.mensajeWhatsapp.findUnique({ where: { waMessageId: idNota }, select: { contenido: true } }))
      .toMatchObject({ contenido: { texto: "[Nota de voz]" } });
    expect(await db.conversacionWhatsapp.count({ where: { barberiaId: a, canal: `meta:${numeros[0]}` } })).toBe(1);
    const resumen = await app.inject({ url: ruta, headers });
    expect(resumen.json()).toMatchObject({ consumo: { dia: { solicitudes: 0 }, voz: { dia: { solicitudes: 1, exitos: 1, segundosAudio: 1 } } } });
    expect(resumen.body).not.toContain(claveGroq);
    expect(await db.consumoIaWhatsapp.count({ where: { barberiaId: b } })).toBe(0);

    const guardarVoz = await app.inject({ method: "POST", url: `${ruta}/ajustes`, headers,
      payload: { version: 1, modeloVoz: "whisper-large-v3", audiosDia: 4 } });
    expect(guardarVoz.json()).toMatchObject({ configuracion: { proveedor: "reglas", modeloVoz: "whisper-large-v3", vozAutorizada: true } });
    const guardarMisma = await app.inject({ method: "POST", url: `${ruta}/credencial`, headers,
      payload: { version: 2, proveedor: "groq", modelo: MODELOS_IA.groq, clave: claveGroq } });
    expect(guardarMisma.json()).toMatchObject({ configuracion: { vozAutorizada: true, version: 3 } });
    await enviar(0, nota);
    expect(transcripciones.at(-1)?.modelo).toBe("whisper-large-v3");
    expect(salidas.at(-1)).toContain("Se alcanzó el límite de audios");

    const otroCliente = "59170000021";
    const persona = await db.cliente.create({ data: { barberiaId: a, telefono: `+${otroCliente}` } });
    const barbero = await db.barbero.create({ data: { barberiaId: a, nombre: "Barbero de prueba" } });
    const servicio = await db.servicio.findFirstOrThrow({ where: { barberiaId: a, nombre: "Corte Ficticio" } });
    const cita = await db.reserva.create({ data: { barberiaId: a, clienteId: persona.id, barberoId: barbero.id, servicioId: servicio.id,
      inicio: new Date(Date.now() + 86_400_000), fin: new Date(Date.now() + 88_200_000), precioCentavos: 4700, estado: "CONFIRMADA" } });
    transcripcion = "Quiero cancelar mi cita, por favor.";
    await enviar(0, { ...nota, from: otroCliente });
    expect(salidas.at(-1)).toContain("¿Quieres cancelar esta cita?");
    transcripcion = "Sí, acepto.";
    await enviar(0, { ...nota, from: otroCliente });
    expect(salidas.at(-1)).toContain("Tu cita sigue agendada");
    expect(await db.reserva.findUnique({ where: { id: cita.id } })).toMatchObject({ estado: "CONFIRMADA" });
    expect(botones[0]).toMatch(/^c:si:confirmar-cancelacion:/);
    await enviar(0, { from: otroCliente, type: "interactive", interactive: { type: "button_reply",
      button_reply: { id: botones[0], title: "Sí, cancelar" } } });
    expect(salidas.at(-1)).toBe("Cita cancelada.");
    expect(await db.reserva.findUnique({ where: { id: cita.id } })).toMatchObject({ estado: "CANCELADA" });

    const rotar = await app.inject({ method: "POST", url: `${ruta}/credencial`, headers,
      payload: { version: 3, proveedor: "groq", modelo: MODELOS_IA.groq, clave: "clave-ficticia-rotada-de-prueba" } });
    expect(rotar.statusCode).toBe(200);
    await enviar(0, nota);
    expect(mediaConsultada).toEqual(Array(4).fill(numeros[0]));
    const final = await app.inject({ url: ruta, headers });
    expect(final.json()).toMatchObject({ configuracion: { vozAutorizada: false }, consumo: {
      voz: { dia: { solicitudes: 4, exitos: 3, fallos: 1 } },
    } });
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await app.close();
    await db.barberia.deleteMany({ where: { id: { in: ids } } });
    if (administradorId) await db.administrador.deleteMany({ where: { id: administradorId } });
    await db.$disconnect();
  }
}, 25_000);
