import { createHmac, randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import pino from "pino";
import sharp from "sharp";
import { expect, it, vi } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { AJUSTES_WHATSAPP } from "../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { COMPROBANTE_RECIBIDO } from "../../src/application/bot-whatsapp/casos/adelantos-chat.js";
import { fechaLocal, instanteDesdeHoraLocal, sumarDias } from "../../src/domain/compartido/zona-horaria.js";
import { venceQr } from "../../src/domain/adelantos/adelanto.js";
import { CARPETA_ARCHIVOS_PUBLICOS } from "../../src/infrastructure/archivos/carpetas.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { CifradoTokenWhatsapp } from "../../src/infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("adelanto por QR: el cliente manda el comprobante, el dueño lo ve y al tocar «Pago recibido» la cita queda confirmada", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const app = await crearServidor({ logger: pino({ level: "silent" }), origenesPermitidos: [], verificarBaseDatos: async () => true });
  const claves = "cd".repeat(32);
  const firma = "secreto-de-webhook-adelanto";
  const numero = "10000096001";
  const dueno = "59170000601", cliente = "59170000603";
  const mediaId = "10000096231";
  const foto = await sharp({ create: { width: 400, height: 700, channels: 3, background: "#f0f0f0" } }).jpeg().toBuffer();
  const envios: { to: string; texto: string; botones: string[]; titulos: string[]; imagen: boolean; plantilla?: string }[] = [];
  const tareas: { nombre: string; datos: object }[] = [];
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (recurso, opts) => {
    const u = new URL(String(recurso));
    if (u.pathname.endsWith(`/${mediaId}`)) {
      return Response.json({ id: mediaId, url: "https://lookaside.fbsbx.com/foto", mime_type: "image/jpeg", file_size: foto.length });
    }
    if (u.href === "https://lookaside.fbsbx.com/foto") return new Response(new Uint8Array(foto), { headers: { "content-type": "image/jpeg" } });
    if (u.pathname.endsWith("/media")) return Response.json({ id: `media-${randomUUID()}` });
    const datos = JSON.parse(String(opts?.body ?? "{}"));
    if (u.pathname.endsWith("/messages")) {
      const botones = ((datos.interactive?.action?.buttons ?? []) as { reply: { id: string; title: string } }[]).map((b) => b.reply);
      envios.push({
        to: datos.to,
        texto: datos.text?.body ?? datos.interactive?.body?.text ?? datos.image?.caption
          ?? datos.template?.components?.[0]?.parameters?.map((p: { text: string }) => p.text).join(" · ") ?? "",
        botones: botones.map((b) => b.id), titulos: botones.map((b) => b.title),
        imagen: datos.type === "image" || datos.interactive?.header?.type === "image", plantilla: datos.template?.name,
      });
      return Response.json({ messages: [{ id: `wamid.adel.${randomUUID()}` }] });
    }
    throw new Error(`Petición de prueba inesperada: ${u.href}`);
  }));
  let barberiaId: string | undefined;
  try {
    const barberia = await db.barberia.create({ data: { slug: `adelanto-${randomUUID()}`, nombre: "Filo QR", whatsappDueno: `+${dueno}` } });
    barberiaId = barberia.id;
    const zona = barberia.zonaHoraria;
    const servicio = await db.servicio.create({ data: { barberiaId: barberia.id, nombre: "Corte", precioCentavos: 5000, duracionMin: 30 } });
    const diego = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Diego Rojas" } });
    const ahora = new Date();
    await db.cuentaCobro.create({ data: { barberiaId: barberia.id, activo: true, porcentaje: 50, minutosPlazo: 30,
      qrClave: `barberias/${barberia.id}/qr-cobro/prueba.webp`, qrSubidoEn: ahora, qrVenceEn: venceQr(ahora) } });
    const inicio = instanteDesdeHoraLocal(sumarDias(fechaLocal(ahora, zona), 1), 600, zona);
    const clienteFila = await db.cliente.create({ data: { barberiaId: barberia.id, telefono: `+${cliente}`, nombre: "Juan Pérez" } });
    const cita = await db.reserva.create({ data: { barberiaId: barberia.id, clienteId: clienteFila.id, barberoId: diego.id, servicioId: servicio.id,
      inicio, fin: new Date(+inicio + 30 * 60_000), precioCentavos: 5000, estado: "PENDIENTE" } });
    const pago = await db.pagoAdelanto.create({ data: { barberiaId: barberia.id, reservaId: cita.id, montoCentavos: 2500, moneda: "BOB",
      estado: "esperando", venceEn: new Date(+ahora + 30 * 60_000) } });
    await db.conexionWhatsapp.create({ data: {
      barberiaId: barberia.id, phoneNumberId: numero, wabaId: "22596", origen: "meta", verificadaEn: new Date(Date.now() - 120_000),
      numero: "+59170000600", tokenCifrado: new CifradoTokenWhatsapp(Buffer.from(claves, "hex")).cifrar("token-ficticio", `${barberia.id}:${numero}`),
      ajustes: { ...AJUSTES_WHATSAPP, chatbot: true, plantillas: { ...AJUSTES_WHATSAPP.plantillas, equipo: "aviso_equipo_prueba" } },
    } });
    await registrarModulos(app, { db, logger: pino({ level: "silent" }), cola: { encolar: async (nombre, datos) => { tareas.push({ nombre, datos }); }, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_FRONTEND: "https://web.example.invalid", URL_PANEL_ADMIN: "https://panel.example.invalid",
        WHATSAPP_APP_SECRET: firma, WHATSAPP_TOKEN_VERIFICACION: "verificacion-ficticia", WHATSAPP_SIGNUP_APP_ID: "33596",
        WHATSAPP_SIGNUP_CLAVE: claves, WHATSAPP_IA_CLAVE_MAESTRA: claves, WHATSAPP_PLANTILLA_EQUIPO: "aviso_equipo_prueba",
        SECRETO_ENLACES: "secreto-ficticio-de-adelanto-con-qr-local" }) });
    const entrante = (desde: string, mensaje: object) => {
      const value = { metadata: { phone_number_id: numero, display_phone_number: "59170000600" },
        messages: [{ id: `wamid.entra.${randomUUID()}`, from: desde, timestamp: `${Math.floor(Date.now() / 1000)}`, ...mensaje }] };
      const cuerpo = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "22596", changes: [{ field: "messages", value }] }] });
      return app.inject({ method: "POST", url: "/api/whatsapp/webhook", payload: cuerpo, headers: { "content-type": "application/json",
        "x-hub-signature-256": `sha256=${createHmac("sha256", firma).update(cuerpo).digest("hex")}` } });
    };
    const texto = (desde: string, body: string) => entrante(desde, { type: "text", text: { body } });
    const boton = (desde: string, id: string, title: string) => entrante(desde, { type: "interactive", interactive: { type: "button_reply", button_reply: { id, title } } });

    await texto(dueno, "Hola");
    await texto(cliente, "Hola");

    // El cliente no puede confirmar por su cuenta: el bot le reenvía el QR.
    const n0 = envios.length;
    expect((await entrante(cliente, { type: "image", image: { id: mediaId, mime_type: "image/jpeg" } })).statusCode).toBe(200);
    const trasFoto = envios.slice(n0);
    expect(trasFoto.find((e) => e.to === cliente)?.texto).toBe(COMPROBANTE_RECIBIDO);
    expect(trasFoto.find((e) => e.to === dueno)?.texto).toContain("Comprobante de adelanto");
    const enRevision = await db.pagoAdelanto.findUniqueOrThrow({ where: { id: pago.id } });
    expect(enRevision).toMatchObject({ estado: "en_revision" });
    expect(enRevision.comprobanteClave).toMatch(new RegExp(`^barberias/${barberia.id}/comprobantes/${pago.id}-`));

    await texto(dueno, "Ver pagos");
    const tarjeta = envios.at(-1)!;
    expect(tarjeta).toMatchObject({ to: dueno, imagen: true, titulos: ["✅ Pago recibido", "❌ No llegó"] });
    expect(tarjeta.texto).toContain("Juan");

    const n1 = envios.length;
    await boton(dueno, tarjeta.botones[0]!, "✅ Pago recibido");
    expect(await db.reserva.findUniqueOrThrow({ where: { id: cita.id } })).toMatchObject({ estado: "CONFIRMADA" });
    expect(await db.pagoAdelanto.findUniqueOrThrow({ where: { id: pago.id } })).toMatchObject({ estado: "aprobado" });
    const tras = envios.slice(n1);
    expect(tras.find((e) => e.to === cliente)?.texto).toMatch(/confirmada/i);
    expect(tras.find((e) => e.to === dueno)).toBeTruthy();

    // Tocarlo otra vez no hace nada dos veces.
    await boton(dueno, tarjeta.botones[0]!, "✅ Pago recibido");
    expect(await db.pagoAdelanto.count({ where: { reservaId: cita.id, estado: "aprobado" } })).toBe(1);
  } finally {
    if (barberiaId) {
      await db.barberia.delete({ where: { id: barberiaId } }).catch(() => {});
      await rm(join(CARPETA_ARCHIVOS_PUBLICOS, "barberias", barberiaId), { recursive: true, force: true });
    }
    await app.close();
    await db.$disconnect();
    vi.unstubAllGlobals();
  }
}, 60_000);
