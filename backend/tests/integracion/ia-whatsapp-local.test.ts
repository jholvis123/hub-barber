import { createHmac, randomBytes, randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it, vi } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { AJUSTES_IA, MODELOS_IA } from "../../src/application/bot-whatsapp/puertos/configuracion-ia.js";
import { AJUSTES_WHATSAPP } from "../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { ObtenerContactoReserva } from "../../src/application/reservas/casos/obtener-contacto-reserva.js";
import { ReprogramarReservaCliente } from "../../src/application/reservas/casos/reprogramar-reserva-cliente.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { CatalogoReservasPrisma } from "../../src/infrastructure/persistencia/reservas/catalogo-reservas-prisma.js";
import { ConsultasReservaPrisma } from "../../src/infrastructure/persistencia/reservas/consultas-reserva-prisma.js";
import { RepositorioReservasPrisma } from "../../src/infrastructure/persistencia/reservas/repositorio-reservas-prisma.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";
import { CifradoTokenWhatsapp } from "../../src/infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";
import type { EntradaInterpretacion, LecturaConversacion } from "../../src/application/bot-whatsapp/puertos/interpretador-conversacion.js";
import { CatalogoChatCache } from "../../src/infrastructure/persistencia/bot-whatsapp/catalogo-chat-cache.js";
import { ObtenerBarberiaPublica } from "../../src/application/barberias/casos/obtener-barberia-publica.js";
import { ConsultasBarberiaPrisma } from "../../src/infrastructure/persistencia/barberias/consultas-barberia-prisma.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("invalida catálogo y asignaciones del chat después de cambios en otra conexión", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const otraConexion = crearBaseDatos(url.href);
  const ids: string[] = [];
  try {
    const obtener = new ObtenerBarberiaPublica(new ConsultasBarberiaPrisma(db), {
      urlPublica: (ruta: string) => ruta, guardar: async () => {}, eliminar: async () => {},
    });
    const cargar = vi.fn(obtener.ejecutar.bind(obtener));
    const cache = new CatalogoChatCache({ ejecutar: cargar });
    const a = await db.barberia.create({ data: { nombre: "Catálogo ficticio", slug: `catalogo-${randomUUID()}` } });
    ids.push(a.id);
    const b = await db.barberia.create({ data: { nombre: "Otra barbería ficticia", slug: `catalogo-${randomUUID()}` } });
    ids.push(b.id);
    const servicio = await db.servicio.create({ data: { barberiaId: a.id, nombre: "Corte", precioCentavos: 4000, duracionMin: 30 } });
    const barbero = await db.barbero.create({ data: { barberiaId: a.id, nombre: "Álex" } });
    const leer = async (id: string) => {
      const { slug, revisionCatalogo } = await db.barberia.findUniqueOrThrow({ where: { id }, select: { slug: true, revisionCatalogo: true } });
      return cache.ejecutar(slug, id, revisionCatalogo);
    };
    expect((await leer(a.id)).servicios[0]?.precioCentavos).toBe(4000);
    await leer(a.id);
    expect(cargar).toHaveBeenCalledTimes(1);
    expect((await leer(b.id)).servicios).toEqual([]);
    await otraConexion.servicio.update({ where: { id: servicio.id }, data: { precioCentavos: 5500 } });
    await otraConexion.barberoServicio.create({ data: { barberoId: barbero.id, servicioId: servicio.id } });
    const actualizado = await leer(a.id);
    expect(actualizado.servicios[0]?.precioCentavos).toBe(5500);
    expect(actualizado.barberos[0]?.servicioIds).toEqual([servicio.id]);
    await otraConexion.barberoServicio.deleteMany({ where: { barberoId: barbero.id } });
    expect((await leer(a.id)).barberos[0]?.servicioIds).toEqual([]);
  } finally {
    await db.barberia.deleteMany({ where: { id: { in: ids } } });
    await otraConexion.$disconnect();
    await db.$disconnect();
  }
});

it.skipIf(!urlPrueba)("simula una conversación completa con BYOK sin autorizar datos reales ni guardar citas", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const logger = pino({ level: "silent" });
  const origin = "https://panel.example.invalid";
  const app = await crearServidor({ logger, origenesPermitidos: [origin], verificarBaseDatos: async () => true });
  const ids: string[] = [];
  const correo = `${randomUUID()}@example.invalid`;
  const contrasena = "contraseña ficticia del simulador";
  const maestra = randomBytes(32).toString("hex");
  const entradas: EntradaInterpretacion[] = [];
  const entradasGroq: EntradaInterpretacion[] = [];
  const claveGemini = "clave-ficticia-gemini-simulador";
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (recurso, opciones) => {
    const destino = new URL(String(recurso));
    if (destino.hostname === "api.groq.com") {
      expect(new Headers(opciones?.headers).get("Authorization")).toBe("Bearer clave-ficticia-groq-simulador");
      const cuerpo = JSON.parse(String(opciones?.body));
      entradasGroq.push(JSON.parse(cuerpo.messages[1].content));
      const lectura = { intencion: "servicios", servicio: null, barbero: null, fecha: null, hora: null };
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(lectura) } }],
        usage: { prompt_tokens: 72, completion_tokens: 20 } });
    }
    expect(destino.href).toMatch(/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.(?:5-flash-lite|6-flash):generateContent$/);
    expect(new Headers(opciones?.headers).get("x-goog-api-key")).toBe(claveGemini);
    const solicitud = JSON.parse(String(opciones?.body));
    expect(solicitud.generationConfig.thinkingConfig).toEqual({ thinkingLevel: "MINIMAL" });
    const entrada = JSON.parse(solicitud.contents[0].parts[0].text) as EntradaInterpretacion;
    entradas.push(entrada);
    const manana = new Date(`${entrada.hoy}T12:00:00Z`);
    manana.setUTCDate(manana.getUTCDate() + 1);
    const lecturas: LecturaConversacion[] = [
      { intencion: "hola", servicio: null, barbero: null, fecha: null, hora: null },
      { intencion: "servicios", servicio: 1, barbero: null, fecha: null, hora: null },
      { intencion: "reservar", servicio: 1, barbero: 1, fecha: manana.toISOString().slice(0, 10), hora: "15:00" },
      { intencion: "continuar", servicio: null, barbero: null, fecha: null, hora: "15:30" },
    ];
    const libre = entrada.mensaje === "Hola, bro." ? lecturas[0]
      : entrada.mensaje === "Mañana a las tres con el primero" ? lecturas[2]
        : entrada.mensaje.startsWith("Consulta comparativa") ? lecturas[1] : undefined;
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(libre ?? lecturas[entradas.length - 1]) }] } }],
      usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 35 } });
  }));
  try {
    const entorno = cargarEntorno({
      DATABASE_URL: url.href, URL_PANEL_ADMIN: origin, WHATSAPP_IA_CLAVE_MAESTRA: maestra, WHATSAPP_IA_DATOS_REALES: "false",
      URL_FRONTEND: "https://web.example.invalid", SECRETO_ENLACES: "secreto-ficticio-de-la-prueba-byok",
    });
    expect(entorno.WHATSAPP_IA_DATOS_REALES).toBe(false);
    await registrarModulos(app, { db, logger, entorno, cola: { encolar: async () => {}, procesar: async () => {} } });
    await db.administrador.create({ data: { correo, rol: "SUPERADMIN", nombre: "Operador ficticio",
      hashContrasena: await new HasheadorScrypt().hashear(contrasena) } });
    const login = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1" }, payload: { correo, contrasena } });
    expect(login.statusCode, login.body).toBe(200);
    const headers = { "x-panel": "1", origin, cookie: String(login.headers["set-cookie"]).split(";")[0]! };
    for (const proveedor of ["gemini", "openai", "deepseek"] as const) {
      const b = await db.barberia.create({ data: { slug: `simular-${randomUUID()}`, nombre: "Nombre interno que no debe viajar" } });
      ids.push(b.id);
      const ruta = `/api/admin/barberias/${b.id}/whatsapp/ia`;
      const clave = proveedor === "gemini" ? claveGemini : `clave-ficticia-${proveedor}-simulador`;
      const guardar = await app.inject({ method: "POST", url: ruta, headers, payload: {
        ...AJUSTES_IA, proveedor, modelo: MODELOS_IA[proveedor], version: 0, clave, nombre: "Apodo interno que no debe viajar",
        promptPersonalizado: "Instrucción personalizada que no debe viajar",
      } });
      expect(guardar.statusCode, guardar.body).toBe(204);
      const vista = await app.inject({ url: ruta, headers });
      expect(vista.json().configuracion).toMatchObject({ proveedor, modelo: MODELOS_IA[proveedor], credencial: "sin-verificar" });
      expect(vista.body).not.toContain(clave);
      expect(vista.body).not.toContain("claveCifrada");
    }
    const [id, otra] = ids as [string, string];
    const credencial = { barberiaId_proveedor: { barberiaId: id, proveedor: "gemini" } };
    const cfg = await db.credencialIaWhatsapp.findUniqueOrThrow({ where: credencial });
    const cifrado = new CifradoTokenWhatsapp(Buffer.from(maestra, "hex"));
    expect(cifrado.descifrar(cfg.claveCifrada!, `ia-whatsapp:${id}:gemini:${MODELOS_IA.gemini}`)).toBe(claveGemini);
    expect(() => cifrado.descifrar(cfg.claveCifrada!, `ia-whatsapp:${otra}:gemini:${MODELOS_IA.gemini}`)).toThrow();
    await db.credencialIaWhatsapp.update({ where: credencial, data: { verificada: true } });
    const ruta = `/api/admin/barberias/${id}/whatsapp/ia/simular`;
    expect((await app.inject({ url: `/api/admin/barberias/${id}/whatsapp/ia`, headers })).json())
      .toMatchObject({ impedimentoWhatsapp: "numero-no-vinculado", configuracion: { impedimento: "datos-reales-desactivados" } });
    expect((await app.inject({ method: "POST", url: ruta, headers, payload: { version: 1, texto: "No acepta entradas libres" } })).statusCode).toBe(400);
    const simulada = await app.inject({ method: "POST", url: ruta, headers, payload: { version: 1, ficticio: true } });
    expect(simulada.statusCode, simulada.body).toBe(200);
    expect(simulada.json().turnos).toMatchObject([
      { mensaje: "hola", motor: "gemini", cita: null, respuesta: expect.stringContaining("¿En qué te puedo ayudar?") },
      { motor: "gemini", cita: null, respuesta: expect.stringMatching(/Bs\s45/) },
      { motor: "gemini", cita: null, respuesta: expect.stringContaining("15:00") },
      { motor: "gemini", cita: null, respuesta: expect.stringContaining("15:30") },
      { motor: "reglas", cita: null, respuesta: expect.stringContaining("tus citas en esta barbería") },
      { motor: "reglas", cita: "CONFIRMADA", respuesta: expect.stringContaining("quedó confirmada") },
    ]);
    expect(entradas[3]?.contexto).toMatchObject({ servicio: 1, barbero: 1, hora: "15:00" });
    expect(entradas).toHaveLength(4);
    expect(entradas.every((entrada) => !entrada.estilo && entrada.servicios[0] === "Corte clásico")).toBe(true);
    expect(await db.reserva.count({ where: { barberiaId: id } })).toBe(0);
    expect(await db.conversacionWhatsapp.count({ where: { barberiaId: id } })).toBe(0);
    expect(await db.consumoIaWhatsapp.count({ where: { barberiaId: otra } })).toBe(0);
    expect((await app.inject({ method: "POST", url: ruta, headers, payload: { version: 1, ficticio: true } })).statusCode).toBe(429);
    expect((await db.credencialIaWhatsapp.findUniqueOrThrow({ where: credencial })).datosReales).toBe(false);
    await db.credencialIaWhatsapp.update({ where: credencial, data: { ultimaPrueba: null } });
    const sesion = randomUUID();
    const turno = async (mensaje: string) => {
      const r = await app.inject({ method: "POST", url: `${ruta}/turno`, headers, payload: { version: 1, sesion, mensaje, ficticio: true } });
      expect(r.statusCode, r.body).toBe(200);
      return r.json();
    };
    expect(await turno("Hola, bro.")).toMatchObject({ motor: "gemini", ms: expect.any(Number) });
    expect(await turno("Mañana a las tres con el primero")).toMatchObject({ motor: "gemini", paso: "confirmar", cita: null });
    expect(entradas.at(-1)?.historial).toBeDefined();
    expect(await turno("Sí, a esa hora nomás")).toMatchObject({ motor: "reglas", cita: "CONFIRMADA" });
    expect(await turno("Quiero hablar con alguien")).toMatchObject({ motor: "reglas", respuesta: expect.stringContaining("el equipo recibiría") });
    expect(entradas).toHaveLength(6);
    const base = ruta.replace(/\/simular$/, "");
    const post = (sufijo: string, payload: object) => app.inject({ method: "POST", url: `${base}${sufijo}`, headers, payload });
    const claveNueva = { proveedor: "groq", modelo: MODELOS_IA.groq, clave: "clave-ficticia-groq-simulador", version: 1 };
    expect((await post("/credencial", { ...claveNueva, clave: undefined })).statusCode).toBe(422);
    const simultaneas = await Promise.all([post("/credencial", claveNueva), post("/credencial", claveNueva)]);
    expect(simultaneas.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const guardada = simultaneas.find((r) => r.statusCode === 200)!;
    expect(guardada.headers["cache-control"]).toBe("no-store");
    expect(guardada.json()).toMatchObject({ configuracion: { version: 2, proveedor: "gemini", proveedores: expect.arrayContaining([
      expect.objectContaining({ proveedor: "groq", modelo: MODELOS_IA.groq, credencial: "sin-verificar" }),
    ]) } });
    expect(guardada.body).not.toContain(claveNueva.clave);
    expect(guardada.body).not.toContain("claveCifrada");
    expect((await post("/probar", { proveedor: "groq", version: 2 })).json()).toMatchObject({ ok: true });
    expect((await app.inject({ url: base, headers })).json().configuracion).toMatchObject({
      proveedor: "gemini", credencial: "verificada", proveedores: expect.arrayContaining([
        expect.objectContaining({ proveedor: "groq", credencial: "verificada" }),
      ]),
    });
    const groq = { barberiaId_proveedor: { barberiaId: id, proveedor: "groq" } };
    await db.credencialIaWhatsapp.updateMany({ where: { barberiaId: id }, data: { ultimaPrueba: null } });
    const comparacion = { version: 2, sesion: randomUUID(), mensaje: "Consulta comparativa: ¿qué servicios hay?", ficticio: true, destinos: [
      { proveedor: "gemini", modelo: MODELOS_IA.gemini, autorizaConsumo: true },
      { proveedor: "groq", modelo: MODELOS_IA.groq, autorizaConsumo: true },
      { proveedor: "gemini", modelo: "gemini-3.6-flash", autorizaConsumo: true },
    ] };
    expect((await post("/simular/comparar", { ...comparacion, destinos: [{ ...comparacion.destinos[0], autorizaConsumo: false }] })).statusCode).toBe(400);
    const comparada = await post("/simular/comparar", comparacion);
    expect(comparada.statusCode, comparada.body).toBe(200);
    expect(comparada.json().resultados).toMatchObject([
      { proveedor: "gemini", validacion: "valida", intencion: "servicios", tokens: { entrada: 100, salida: 35 } },
      { proveedor: "groq", validacion: "valida", intencion: "servicios", tokens: { entrada: 72, salida: 20 } },
      { proveedor: "gemini", modelo: "gemini-3.6-flash", validacion: "valida" },
    ]);
    expect(entradas.at(-1)?.historial).toBeUndefined();
    expect(entradasGroq.at(-1)?.historial).toBeUndefined();
    const seguimiento = await post("/simular/comparar", { ...comparacion, mensaje: "Consulta comparativa: ¿ese mismo?" });
    expect(seguimiento.statusCode, seguimiento.body).toBe(200);
    expect(entradas.at(-1)?.historial).toBeDefined();
    expect(entradasGroq.at(-1)?.historial).toBeDefined();
    expect(await db.conversacionWhatsapp.count({ where: { barberiaId: id, canal: "simulador-byok" } })).toBe(4);
    const activo = (proveedor: "gemini" | "groq", version: number) => ({ ...AJUSTES_IA, version, activa: true, proveedor, modelo: MODELOS_IA[proveedor] });
    expect((await post("", activo("groq", 2))).statusCode).toBe(204);
    expect((await post("", activo("gemini", 3))).statusCode).toBe(204);
    expect((await db.credencialIaWhatsapp.findUniqueOrThrow({ where: groq })).verificada).toBe(true);
    expect((await db.credencialIaWhatsapp.findUniqueOrThrow({ where: credencial })).verificada).toBe(true);
    expect((await post("/revocar", { proveedor: "groq", version: 4 })).statusCode).toBe(204);
    expect(await db.credencialIaWhatsapp.findUniqueOrThrow({ where: groq })).toMatchObject({
      verificada: false, datosReales: false, claveCifrada: expect.any(String), ultimoError: "revocada",
    });
    expect((await post("/eliminar", { proveedor: "groq", version: 5 })).statusCode).toBe(204);
    expect(await db.credencialIaWhatsapp.findUnique({ where: groq })).toBeNull();
    expect((await db.configuracionIaWhatsapp.findUniqueOrThrow({ where: { barberiaId: id } })).activa).toBe(true);
    expect(await db.reserva.count({ where: { barberiaId: id } })).toBe(0);
    expect(await db.mensajeWhatsapp.count({ where: { barberiaId: id } })).toBe(0);
  } finally {
    await app.close();
    await db.registroAuditoria.deleteMany({ where: { barberiaId: { in: ids } } });
    await db.barberia.deleteMany({ where: { id: { in: ids } } });
    await db.administrador.deleteMany({ where: { correo } });
    await db.$disconnect();
    vi.unstubAllGlobals();
  }
}, 25_000);

it.skipIf(!urlPrueba)("separa claves, aprobaciones, cuotas y errores entre barberías hasta el webhook firmado", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const logger = pino({ level: "silent" });
  const origen = "https://panel.example.invalid";
  const crearApp = () => crearServidor({ logger, origenesPermitidos: [origen], verificarBaseDatos: async () => true });
  let app = await crearApp();
  const barberias: string[] = [];
  const cuentas: string[] = [];
  const secretos = ["credencial-ficticia-barberia-a", "credencial-ficticia-barberia-b"];
  const credencialesVistas: string[] = [];
  const cuerpos: string[] = [];
  const salidas: string[] = [];
  const appSecret = "firma-ficticia-de-integracion";
  let respuestaProveedor = 200;
  let fallaGroq = false;
  const llamadasCambio: { host: string; modelo: string; clave: string | null }[] = [];
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (entrada, init) => {
    const url = new URL(String(entrada));
    if (url.hostname === "graph.facebook.com") {
      const cuerpo = JSON.parse(String(init?.body));
      salidas.push(cuerpo.text?.body ?? cuerpo.interactive?.body?.text);
      return Response.json({ messages: [{ id: `wamid.saliente.${randomUUID()}` }] });
    }
    if (url.hostname === "api.groq.com" || url.hostname === "api.deepseek.com") {
      llamadasCambio.push({ host: url.hostname, modelo: JSON.parse(String(init?.body)).model, clave: new Headers(init?.headers).get("authorization") });
      if (fallaGroq && url.hostname === "api.groq.com") return Response.json({}, { status: 503 });
      return Response.json({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ intencion: "servicios", servicio: null, barbero: null, fecha: null, hora: null }) } }],
        usage: { prompt_tokens: 100, completion_tokens: 30 },
      });
    }
    if (url.hostname !== "generativelanguage.googleapis.com") throw new Error("Destino ajeno al proveedor BYOK");
    credencialesVistas.push(new Headers(init?.headers).get("x-goog-api-key")!);
    cuerpos.push(String(init?.body));
    if (credencialesVistas.at(-1) === secretos[1]) return Response.json({}, { status: 403 });
    if (respuestaProveedor !== 200) return Response.json({}, { status: respuestaProveedor });
    const mensaje = JSON.parse(JSON.parse(String(init?.body)).contents[0].parts[0].text).mensaje;
    const baseLectura = { servicio: null, barbero: null, fecha: null, hora: null, franja: null };
    const lectura = mensaje === "Solo tienes ese?"
      ? { ...baseLectura, intencion: "alternativas", respuesta: "Sí, ese es el único servicio." }
      : mensaje === "Que servicios tienen?"
        ? { ...baseLectura, intencion: "servicios", respuesta: "Solo ofrecemos {{dato}}." }
        : mensaje === "Qué días tienen libres?"
          ? { ...baseLectura, intencion: "horarios", agenda: "proximos", equipo: "cualquiera", respuesta: "Encontré estas opciones: {{dato}}." }
        : { ...baseLectura, intencion: mensaje === "hola" ? "hola" : "servicios", introduccion: "¡Claro, con gusto!" };
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(lectura) }] } }],
      usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 52, thoughtsTokenCount: 3 } });
  }));

  try {
    const secreto = "contraseña ficticia de integración";
    const hash = await new HasheadorScrypt().hashear(secreto);
    const cuenta = async (rol: "SUPERADMIN" | "DUENO", barberiaId?: string) => {
      const correo = `${randomUUID()}@example.invalid`;
      const administrador = await db.administrador.create({ data: {
        rol, barberiaId, hashContrasena: hash, correo, nombre: "Cuenta ficticia",
      } });
      cuentas.push(administrador.id);
      const r = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1" },
        payload: { correo, contrasena: secreto } });
      expect(r.statusCode, r.body).toBe(200);
      return { "x-panel": "1", origin: origen, cookie: String(r.headers["set-cookie"]).split(";")[0]! };
    };
    const dependencias = {
      db, logger, cola: { encolar: async () => {}, procesar: async () => {} },
      entorno: cargarEntorno({
        DATABASE_URL: url.href, URL_PANEL_ADMIN: origen, URL_FRONTEND: "https://web.example.invalid",
        WHATSAPP_IA_CLAVE_MAESTRA: "ef".repeat(32), WHATSAPP_IA_DATOS_REALES: "true",
        WHATSAPP_IA_PROVEEDOR: "openai", OPENAI_API_KEY: "global-ficticia-nunca-usada",
        WHATSAPP_APP_SECRET: appSecret, WHATSAPP_TOKEN_VERIFICACION: "verificacion-ficticia",
        SECRETO_ENLACES: "secreto-ficticio-only-para-pruebas-locales",
      }),
    };
    await registrarModulos(app, dependencias);
    for (const i of [0, 1]) {
      const b = await db.barberia.create({ data: { nombre: `Salón ficticio ${i}`, slug: `ia-${randomUUID()}` } });
      barberias.push(b.id);
      await db.conexionWhatsapp.create({ data: { barberiaId: b.id, phoneNumberId: `987654321234${i}`,
        wabaId: "1234567891", numero: `+1591555010${i}`, verificadaEn: new Date(), ajustes: { ...AJUSTES_WHATSAPP, chatbot: true } } });
      vi.stubEnv(`WHATSAPP_CONN_987654321234${i}`, `wa-ficticia-${i}`);
    }
    const [a, b] = barberias as [string, string];
    const duenoA = await cuenta("DUENO", a);
    const duenoB = await cuenta("DUENO", b);
    const superadmin = await cuenta("SUPERADMIN");
    const base = (id: string) => `/api/admin/barberias/${id}/whatsapp/ia`;
    const post = (id: string, ruta: string, headers: typeof duenoA, payload: object) =>
      app.inject({ method: "POST", url: `${base(id)}${ruta}`, headers, payload });
    const conf = { ...AJUSTES_IA, proveedor: "gemini", modelo: MODELOS_IA.gemini, activa: true, nombre: "Asistente ficticio",
      promptPersonalizado: "Usa una cortesía boliviana breve." };
    expect((await app.inject({ url: base(b), headers: duenoA })).statusCode).toBe(403);
    expect((await post(b, "", duenoA, { ...conf, version: 0, clave: secretos[0] })).statusCode).toBe(403);
    expect((await app.inject({ url: base(a), headers: duenoA })).statusCode).toBe(403);
    expect((await app.inject({ url: base(b), headers: duenoB })).statusCode).toBe(403);
    for (const ruta of ["", "/eliminar", "/probar", "/simular", "/aprobar", "/credencial", "/simular/comparar"]) {
      expect((await post(a, ruta, duenoA, { ...conf, version: 0, clave: secretos[0] })).statusCode).toBe(403);
    }
    expect((await post(a, "", { ...superadmin, origin: "https://otro.example.invalid" }, { ...conf, version: 0 })).statusCode).toBe(403);
    expect((await post(a, "", superadmin, { ...conf, modelo: MODELOS_IA.openai, version: 0 })).statusCode).toBe(400);
    expect((await post(a, "", superadmin, { ...conf, version: 0, clave: secretos[0], solicitudesMes: 3 })).statusCode).toBe(204);
    expect((await post(b, "", superadmin, { ...conf, version: 0, clave: secretos[1] })).statusCode).toBe(204);
    expect((await post(a, "", superadmin, { ...conf, version: 0 })).statusCode).toBe(409);
    const credencialA = { barberiaId_proveedor: { barberiaId: a, proveedor: "gemini" } };
    const cfgA = await db.credencialIaWhatsapp.findUniqueOrThrow({ where: credencialA });
    expect(cfgA.claveCifrada).toMatch(/^v1\./);
    expect(cfgA.claveCifrada).not.toContain(secretos[0]);
    const lectura = await app.inject({ url: base(a), headers: superadmin });
    expect(lectura.json()).toMatchObject({ configuracion: { promptPersonalizado: conf.promptPersonalizado } });
    expect(lectura.body).not.toContain("claveCifrada");
    expect(lectura.body).not.toContain(secretos[0]);
    expect(lectura.headers["cache-control"]).toBe("no-store");

    const hola = async (i: number, remitente = "15915550120", mensaje = "hola") => {
      const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{
        field: "messages", value: { metadata: { phone_number_id: `987654321234${i}` },
           contacts: [{ wa_id: remitente, profile: { name: "Nombre ficticio cliente" } }],
           messages: [{ id: `wamid.${randomUUID()}`, from: remitente, type: "text", timestamp: `${Math.floor(Date.now() / 1000)}`,
             text: { body: mensaje } }],
        },
      }] }] });
      const r = await app.inject({ method: "POST", url: "/api/whatsapp/webhook", payload: body,
        headers: { "content-type": "application/json", "x-hub-signature-256": `sha256=${createHmac("sha256", appSecret).update(body).digest("hex")}` } });
      expect(r.statusCode).toBe(200);
    };
    await hola(9); // Phone Number ID ajeno al directorio de prueba.
    expect(salidas).toHaveLength(0);
    await hola(0);
    expect(credencialesVistas).toHaveLength(0);
    expect((await app.inject({ url: base(a), headers: superadmin })).json()).toMatchObject({
      impedimentoWhatsapp: null, configuracion: { impedimento: "sin-verificar" },
    });
    expect((await post(a, "/probar", superadmin, { version: 1 })).json()).toMatchObject({ ok: true });
    expect((await post(a, "/probar", superadmin, { version: 1 })).statusCode).toBe(429);
    expect((await post(b, "/probar", superadmin, { version: 1 })).json()).toMatchObject({ ok: false, error: "credencial" });
    expect(cuerpos[0]).toContain("Corte ficticio");
    expect(cuerpos[0]).not.toContain("Asistente ficticio");
    await hola(0);
    expect(credencialesVistas).toHaveLength(2);
    // Un saludo empieza una conversación nueva: vuelve la bienvenida con sus opciones.
    expect(salidas.at(-1)).toContain("¿O prefieres que te cuente algo antes?");
    expect((await app.inject({ url: base(a), headers: superadmin })).json()).toMatchObject({
      configuracion: { credencial: "verificada", impedimento: "sin-aprobacion" },
      consumo: { motivosReglas: expect.arrayContaining([{ motivo: "sin-aprobacion", total: 1 }]) },
    });
    expect((await post(a, "/aprobar", duenoA, { version: 1, aprobar: true })).statusCode).toBe(403);
    expect((await post(a, "/aprobar", superadmin, { version: 1, aprobar: true })).statusCode).toBe(204);
    const clienteNuevo = "15915550121";
    await db.configuracionIaWhatsapp.update({ where: { barberiaId: a }, data: { activa: false } });
    await hola(0, "15915550123");
    expect(credencialesVistas).toHaveLength(2);
    expect((await app.inject({ url: base(a), headers: superadmin })).json())
      .toMatchObject({ configuracion: { impedimento: "ia-inactiva" } });
    await db.configuracionIaWhatsapp.update({ where: { barberiaId: a }, data: { activa: true } });
    await hola(0, clienteNuevo);
    // El saludo de la IA va en la tarjeta de bienvenida; el último mensaje son las opciones.
    expect(salidas.at(-2)).toMatch(/¡Claro, con gusto! Soy Asistente ficticio/);
    expect(cuerpos.at(-1)).not.toContain(clienteNuevo);
    expect(cuerpos.at(-1)).not.toContain("Nombre ficticio cliente");
    expect(JSON.parse(JSON.parse(cuerpos.at(-1)!).contents[0].parts[0].text).estilo).toMatchObject({ guiaDeCortesia: conf.promptPersonalizado });
    expect(JSON.parse(cuerpos.at(-1)!).systemInstruction.parts[0].text).not.toContain(conf.promptPersonalizado);

    const otroCifrado = new CifradoTokenWhatsapp(randomBytes(32));
    await db.credencialIaWhatsapp.update({ where: credencialA, data: {
      claveCifrada: otroCifrado.cifrar(secretos[0]!, `ia-whatsapp:${a}:gemini:${MODELOS_IA.gemini}`),
    } });
    await hola(0, "15915550122");
    expect(credencialesVistas).toHaveLength(3);
    expect((await app.inject({ url: base(a), headers: superadmin })).json()).toMatchObject({
      configuracion: { impedimento: "descifrado" },
      consumo: { motivosReglas: expect.arrayContaining([{ motivo: "descifrado", total: 1 }]) },
    });
    await db.credencialIaWhatsapp.update({ where: credencialA, data: { claveCifrada: cfgA.claveCifrada } });

    respuestaProveedor = 429;
    await hola(0);
    expect(salidas.at(-1)).toContain("¿O prefieres que te cuente algo antes?");
    await hola(0);
    await hola(1);
    expect(credencialesVistas).toEqual([secretos[0], secretos[1], secretos[0], secretos[0]]);
    const vista = await app.inject({ url: base(a), headers: superadmin });
    expect(vista.json()).toMatchObject({
      configuracion: { pausada: true, impedimento: "pausa-proveedor" },
      consumo: {
        mes: { solicitudes: 3, exitos: 2, fallos: 1, ultimoError: "429", reservados: 0 },
        modelos: expect.arrayContaining([
          expect.objectContaining({ proveedor: "gemini", modelo: MODELOS_IA.gemini, origen: "verificacion", exitos: 1, fallos: 0 }),
          expect.objectContaining({ proveedor: "gemini", modelo: MODELOS_IA.gemini, origen: "whatsapp", exitos: 1, fallos: 1 }),
        ]),
      },
    });
    expect(vista.json().consumo.motivosReglas).toEqual(expect.arrayContaining([
      { motivo: "429", total: 1 }, { motivo: "pausa-proveedor", total: 1 },
    ]));
    expect(vista.json().consumo.rendimiento).toMatchObject({
      respuestas: expect.arrayContaining([
        { motor: "gemini", modelo: MODELOS_IA.gemini, total: 1 }, { motor: "reglas", modelo: null, total: expect.any(Number) },
      ]),
      latencia: expect.arrayContaining(["recepcion", "cola", "postgres", "proveedor", "envio", "motor", "procesamiento", "total"]
        .map((etapa) => expect.objectContaining({ etapa, p95: expect.any(Number), muestras: expect.any(Number) }))),
      contexto: expect.arrayContaining(["mensaje", "catalogo", "reserva", "esquema", "instrucciones", "personalidad", "historial"]
        .map((parte) => expect.objectContaining({ parte, promedioBytes: expect.any(Number) }))),
    });
    await db.credencialIaWhatsapp.update({ where: credencialA, data: { bloqueoHasta: null } });
    await hola(0, clienteNuevo);
    expect(credencialesVistas).toHaveLength(4); // Se acabó la cuota mensual, incluso sin la pausa.
    expect((await app.inject({ url: base(a), headers: superadmin })).json().consumo.motivosReglas)
      .toContainEqual({ motivo: "cuota-mes", total: 1 });
    expect((await post(a, "", superadmin, { ...conf, version: 2, clave: "clave-ficticia-de-reemplazo" })).statusCode).toBe(204);
    expect(await db.credencialIaWhatsapp.findUniqueOrThrow({ where: credencialA })).toMatchObject({ verificada: false, datosReales: false });
    expect((await post(a, "/eliminar", superadmin, { version: 3 })).statusCode).toBe(204);
    expect(await db.credencialIaWhatsapp.findUnique({ where: credencialA })).toBeNull();
    expect(await db.configuracionIaWhatsapp.findUniqueOrThrow({ where: { barberiaId: a } })).toMatchObject({ activa: false });
    expect(await db.registroAuditoria.count({ where: { barberiaId: a, accion: { startsWith: "ia." } } })).toBe(5);

    const barbero = await db.barbero.create({ data: { barberiaId: a, nombre: "Equipo ficticio" } });
    const servicio = await db.servicio.create({ data: { barberiaId: a, nombre: "Corte", precioCentavos: 6000, duracionMin: 30 } });
    const telefono = "+15915550120";
    const cliente = await db.cliente.create({ data: { barberiaId: a, telefono } });
    const crearCita = (inicio: string, fin: string) => db.reserva.create({ data: {
      barberiaId: a, clienteId: cliente.id, barberoId: barbero.id, servicioId: servicio.id,
      inicio: new Date(inicio), fin: new Date(fin), precioCentavos: 4000, estado: "CONFIRMADA",
    } });
    const original = await crearCita("2027-01-03T14:00:00Z", "2027-01-03T14:30:00Z");
    await crearCita("2027-01-03T15:00:00Z", "2027-01-03T15:30:00Z");
    // Fuerza el caso donde otro cliente tomó el horario después de la lectura de disponibilidad.
    const verificador = { estaDisponible: vi.fn().mockResolvedValue(true) };
    const mover = new ReprogramarReservaCliente({
      reservas: new RepositorioReservasPrisma(db), contacto: new ObtenerContactoReserva(new ConsultasReservaPrisma(db)),
      catalogo: new CatalogoReservasPrisma(db), verificador, reloj: { ahora: () => new Date("2027-01-01T15:00:00Z") },
    });
    const datos = { barberiaId: a, reservaId: original.id, telefono, inicioAnterior: original.inicio, inicio: new Date("2027-01-03T15:00:00Z") };
    await expect(mover.ejecutar({ ...datos, barberiaId: b })).rejects.toMatchObject({ codigo: "NO_ENCONTRADO" });
    await expect(mover.ejecutar({ ...datos, telefono: "+15915550177" })).rejects.toMatchObject({ codigo: "NO_ENCONTRADO" });
    expect(verificador.estaDisponible).not.toHaveBeenCalled();
    await expect(mover.ejecutar(datos)).rejects.toMatchObject({ codigo: "CONFLICTO" });
    expect(await db.reserva.findUniqueOrThrow({ where: { id: original.id } })).toMatchObject({ inicio: original.inicio });
    const inicioNuevo = new Date("2027-01-03T16:00:00Z");
    await mover.ejecutar({ ...datos, inicio: inicioNuevo });
    expect(await db.reserva.findUniqueOrThrow({ where: { id: original.id } })).toMatchObject({
      inicio: inicioNuevo, precioCentavos: 4000, estado: "CONFIRMADA",
    });
    await expect(mover.ejecutar({ ...datos, inicio: inicioNuevo })).rejects.toMatchObject({ codigo: "CONFLICTO" });
    const hiloMemoria = await db.hiloWhatsapp.findFirstOrThrow({ where: { barberiaId: a, destinatario: telefono } });
    const reiniciar = `/memoria/${hiloMemoria.id}/reiniciar`;
    expect((await post(a, reiniciar, duenoA, { confirmar: true })).statusCode).toBe(403);
    expect((await post(b, reiniciar, superadmin, { confirmar: true })).statusCode).toBe(404);
    expect((await post(a, reiniciar, superadmin, { confirmar: true })).statusCode).toBe(204);
    expect(await db.conversacionWhatsapp.count({ where: { barberiaId: a, interlocutor: telefono } })).toBe(0);
    expect(await db.reserva.findUniqueOrThrow({ where: { id: original.id } })).toMatchObject({ estado: "CONFIRMADA" });

    // Mismo adaptador, datos de negocio equivalentes y dos entradas independientes.
    respuestaProveedor = 200;
    const paridad = await db.barberia.create({ data: { nombre: "Barbería ficticia", slug: `paridad-${randomUUID()}` } });
    barberias.push(paridad.id);
    const servicioAgenda = await db.servicio.create({ data: { barberiaId: paridad.id, nombre: "Corte clásico", precioCentavos: 4500, duracionMin: 30 } });
    const barberoAgenda = await db.barbero.create({ data: { barberiaId: paridad.id, nombre: "Profesional ficticio" } });
    await db.barberoServicio.create({ data: { barberoId: barberoAgenda.id, servicioId: servicioAgenda.id } });
    await db.horarioLaboral.createMany({ data: Array.from({ length: 7 }, (_, diaSemana) => ({
      barberoId: barberoAgenda.id, diaSemana, inicioMin: 600, finMin: 660,
    })) });
    await db.conexionWhatsapp.create({ data: { barberiaId: paridad.id, phoneNumberId: "9876543212342",
      wabaId: "1234567891", numero: "+15915550102", verificadaEn: new Date(), ajustes: { ...AJUSTES_WHATSAPP, chatbot: true } } });
    vi.stubEnv("WHATSAPP_CONN_9876543212342", "wa-ficticia-2");
    const claveParidad = "credencial-ficticia-paridad-local";
    expect((await post(paridad.id, "", superadmin, { ...conf, version: 0, clave: claveParidad })).statusCode).toBe(204);
    expect((await post(paridad.id, "/probar", superadmin, { version: 1 })).json()).toMatchObject({ ok: true });
    expect((await post(paridad.id, "/aprobar", superadmin, { version: 1, aprobar: true })).statusCode).toBe(204);
    await db.credencialIaWhatsapp.update({ where: { barberiaId_proveedor: { barberiaId: paridad.id, proveedor: "gemini" } }, data: { ultimaPrueba: null } });
    const sesion = randomUUID();
    for (const mensaje of ["Que servicios tienen?", "Solo tienes ese?"]) {
      await hola(2, "15915550124", mensaje);
      const sim = await post(paridad.id, "/simular/turno", superadmin, { version: 2, sesion, ficticio: true, mensaje });
      expect(sim.statusCode, sim.body).toBe(200);
      expect(sim.json()).toMatchObject({ redaccionIa: true, respuesta: salidas.at(-1) });
    }
    expect(salidas.slice(-2)).toEqual(["Solo ofrecemos Corte clásico — Bs\u00a045 · 30 min.", "Sí, ese es el único servicio."]);
    const antesAgenda = credencialesVistas.length;
    await hola(2, "15915550124", "Qué días tienen libres?");
    // Web primero: el bot real muestra las horas libres y la hora se elige en la página; debajo, opciones para seguir.
    expect(salidas.at(-1)).toContain("¿Prefieres otro día u otro barbero?");
    expect(salidas.at(-2)).toMatch(/^Estos son los horarios libres:\n• 10:\d{2} · \d{4}-\d{2}-\d{2} con Profesional ficticio/);
    expect(credencialesVistas.length - antesAgenda).toBe(1);
    expect(await db.reserva.count({ where: { barberiaId: paridad.id } })).toBe(0);
    const resumenAgenda = await app.inject({ url: base(paridad.id), headers: superadmin });
    expect(resumenAgenda.json().consumo.rendimiento.latencia).toContainEqual(expect.objectContaining({ etapa: "agenda", muestras: 1 }));

    const id = paridad.id;
    const qwen = "qwen/qwen3.8-27b";
    const credencialGroq = "credencial-groq-ficticia-paridad";
    const credencialDeepSeek = "credencial-deepseek-ficticia-paridad";
    expect((await post(id, "", superadmin, { ...conf, version: 2, proveedor: "deepseek", modelo: MODELOS_IA.deepseek, clave: credencialDeepSeek })).statusCode).toBe(204);
    expect((await post(id, "/credencial", superadmin, { version: 3, proveedor: "groq", modelo: qwen, clave: credencialGroq })).statusCode).toBe(200);
    const seleccion = { version: 4, proveedor: "groq", modelo: qwen };
    expect((await post(id, "/seleccion", superadmin, seleccion)).statusCode).toBe(422);
    expect((await post(id, "/probar", superadmin, { version: 4, proveedor: "groq" })).json()).toMatchObject({ ok: true });
    expect((await app.inject({ url: base(id), headers: superadmin })).json()).toMatchObject({
      configuracion: { proveedor: "deepseek", modelo: MODELOS_IA.deepseek },
      consumo: { modelos: expect.arrayContaining([{ proveedor: "groq", modelo: qwen, origen: "verificacion", solicitudes: 1,
        exitos: 1, fallos: 0, entrada: 100, salida: 30, reservados: 0, costoEstimadoUsd: 0 }]) },
    });
    expect((await post(id, "/seleccion", superadmin, { ...seleccion, modelo: MODELOS_IA.groq })).statusCode).toBe(422);
    expect((await post(id, "/seleccion", superadmin, seleccion)).json()).toMatchObject({
      configuracion: { proveedor: "groq", modelo: qwen, version: 5, impedimento: "sin-aprobacion" },
    });
    expect((await post(id, "/ajustes", superadmin, { version: 5, proveedor: "deepseek" })).statusCode).toBe(400);
    expect((await post(id, "/ajustes", superadmin, { version: 5, personalidad: "a".repeat(1001) })).statusCode).toBe(400);
    expect((await post(id, "/ajustes", superadmin, { version: 5, promptPersonalizado: "á".repeat(2001) })).statusCode).toBe(400);
    const estilo = { personalidad: "á".repeat(1000), promptPersonalizado: "ñ".repeat(2000) };
    expect((await post(id, "/ajustes", superadmin, { version: 5, ...estilo })).json()).toMatchObject({
      configuracion: { proveedor: "groq", modelo: qwen, version: 6, ...estilo },
    });
    expect((await post(id, "/ajustes", superadmin, { version: 6, memoriaHoras: 12, solicitudesDia: 20 })).statusCode).toBe(200);
    expect((await post(id, "/aprobar", superadmin, { version: 7, proveedor: "groq", aprobar: true })).statusCode).toBe(204);
    expect(await db.configuracionIaWhatsapp.findUnique({ where: { barberiaId: id } })).toMatchObject({
      proveedor: "groq", modeloActivo: qwen, ...estilo, memoriaHoras: 12, solicitudesDia: 20,
    });

    await app.close();
    app = await crearApp();
    await registrarModulos(app, dependencias);
    const nuevaSesion = await cuenta("SUPERADMIN");
    expect((await app.inject({ url: base(id), headers: nuevaSesion })).json()).toMatchObject({
      configuracion: { proveedor: "groq", modelo: qwen, version: 8, impedimento: null, ...estilo },
    });
    expect((await post(id, "/credencial", nuevaSesion, { ...seleccion, version: 8, clave: credencialGroq })).json()).toMatchObject({
      configuracion: { proveedor: "groq", modelo: qwen, version: 9, credencial: "verificada", datosReales: true, impedimento: null },
    });
    const mensajeGroq = "¿Me puedes contar bien qué cortes ofrecen?";
    await hola(2, "15915550149", mensajeGroq);
    expect(llamadasCambio.at(-1)).toEqual({ host: "api.groq.com", modelo: qwen, clave: `Bearer ${credencialGroq}` });
    expect((await app.inject({ url: base(id), headers: nuevaSesion })).json()).toMatchObject({
      consumo: { rendimiento: { ultimaRespuesta: { motor: "groq", modelo: qwen } },
        modelos: expect.arrayContaining([expect.objectContaining({ proveedor: "groq", modelo: qwen, origen: "whatsapp", exitos: 1 })]) },
    });
    fallaGroq = true;
    await hola(2, "15915550150", mensajeGroq);
    expect(llamadasCambio.map((r) => r.host)).toEqual(["api.groq.com", "api.groq.com", "api.groq.com"]);
    expect((await app.inject({ url: base(id), headers: nuevaSesion })).json()).toMatchObject({
      configuracion: { proveedor: "groq", modelo: qwen },
      consumo: { rendimiento: { ultimaRespuesta: { motor: "reglas", modelo: null } },
        modelos: expect.arrayContaining([expect.objectContaining({ proveedor: "groq", modelo: qwen, origen: "whatsapp", exitos: 1, fallos: 1 })]) },
    });
    expect((await post(id, "/credencial", nuevaSesion, { version: 9, proveedor: "groq", modelo: MODELOS_IA.groq })).statusCode).toBe(200);
    expect((await app.inject({ url: base(id), headers: nuevaSesion })).json()).toMatchObject({
      configuracion: { proveedor: "groq", modelo: qwen, impedimento: "sin-verificar",
        proveedores: expect.arrayContaining([expect.objectContaining({ proveedor: "groq", modelo: MODELOS_IA.groq })]) },
    });
    expect(await db.credencialIaWhatsapp.findUnique({ where: { barberiaId_proveedor: { barberiaId: id, proveedor: "deepseek" } } }))
      .toMatchObject({ modelo: MODELOS_IA.deepseek, claveCifrada: expect.any(String) });
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await app.close();
    await db.registroAuditoria.deleteMany({ where: { administradorId: { in: cuentas } } });
    await db.administrador.deleteMany({ where: { id: { in: cuentas } } });
    await db.barberia.deleteMany({ where: { id: { in: barberias } } });
    await db.$disconnect();
  }
}, 25_000);
