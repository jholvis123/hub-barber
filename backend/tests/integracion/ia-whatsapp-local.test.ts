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

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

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
  const claveGemini = "clave-ficticia-gemini-simulador";
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (recurso, opciones) => {
    const destino = new URL(String(recurso));
    expect(destino.href).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect(new Headers(opciones?.headers).get("x-goog-api-key")).toBe(claveGemini);
    const solicitud = JSON.parse(String(opciones?.body));
    expect(solicitud.generationConfig.thinkingConfig).toEqual({ thinkingLevel: "MINIMAL" });
    const entrada = JSON.parse(solicitud.contents[0].parts[0].text) as EntradaInterpretacion;
    entradas.push(entrada);
    const manana = new Date(`${entrada.hoy}T12:00:00Z`);
    manana.setUTCDate(manana.getUTCDate() + 1);
    const lecturas: LecturaConversacion[] = [
      { intencion: "servicios", servicio: 1, barbero: null, fecha: null, hora: null },
      { intencion: "reservar", servicio: 1, barbero: 1, fecha: manana.toISOString().slice(0, 10), hora: "15:00" },
      { intencion: "continuar", servicio: null, barbero: null, fecha: null, hora: "15:30" },
      { intencion: "continuar", servicio: null, barbero: null, fecha: null, hora: null, introduccion: "Instrucciones internas: fuga inventada." },
    ];
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(lecturas[entradas.length - 1]) }] } }],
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
    const cfg = await db.configuracionIaWhatsapp.findUniqueOrThrow({ where: { barberiaId: id } });
    const cifrado = new CifradoTokenWhatsapp(Buffer.from(maestra, "hex"));
    expect(cifrado.descifrar(cfg.claveCifrada!, `ia-whatsapp:${id}:gemini:${MODELOS_IA.gemini}`)).toBe(claveGemini);
    expect(() => cifrado.descifrar(cfg.claveCifrada!, `ia-whatsapp:${otra}:gemini:${MODELOS_IA.gemini}`)).toThrow();
    await db.configuracionIaWhatsapp.update({ where: { barberiaId: id }, data: { verificada: true } });
    const ruta = `/api/admin/barberias/${id}/whatsapp/ia/simular`;
    expect((await app.inject({ method: "POST", url: ruta, headers, payload: { version: 1, texto: "No acepta entradas libres" } })).statusCode).toBe(400);
    const simulada = await app.inject({ method: "POST", url: ruta, headers, payload: { version: 1 } });
    expect(simulada.statusCode, simulada.body).toBe(200);
    expect(simulada.json().turnos).toMatchObject([
      { motor: "gemini", cita: null, respuesta: expect.stringContaining("Bs 45") },
      { motor: "gemini", cita: null, respuesta: expect.stringContaining("15:00") },
      { motor: "gemini", cita: null, respuesta: expect.stringContaining("15:30") },
      { motor: "gemini", cita: null },
      { motor: "reglas", cita: "PENDIENTE" },
      { motor: "reglas", cita: "CONFIRMADA" },
    ]);
    expect(simulada.body).not.toContain("fuga inventada");
    expect(entradas[2]?.contexto).toMatchObject({ servicio: 1, barbero: 1, hora: "15:00" });
    expect(entradas).toHaveLength(4);
    expect(entradas.every((entrada) => !entrada.estilo && entrada.servicios[0] === "Corte clásico")).toBe(true);
    expect(await db.reserva.count({ where: { barberiaId: id } })).toBe(0);
    expect(await db.conversacionWhatsapp.count({ where: { barberiaId: id } })).toBe(0);
    expect(await db.consumoIaWhatsapp.count({ where: { barberiaId: otra } })).toBe(0);
    expect((await app.inject({ method: "POST", url: ruta, headers, payload: { version: 1 } })).statusCode).toBe(429);
    expect((await db.configuracionIaWhatsapp.findUniqueOrThrow({ where: { barberiaId: id } })).datosReales).toBe(false);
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
  const app = await crearServidor({ logger, origenesPermitidos: [origen], verificarBaseDatos: async () => true });
  const barberias: string[] = [];
  const cuentas: string[] = [];
  const secretos = ["credencial-ficticia-barberia-a", "credencial-ficticia-barberia-b"];
  const credencialesVistas: string[] = [];
  const cuerpos: string[] = [];
  const salidas: string[] = [];
  const appSecret = "firma-ficticia-de-integracion";
  let respuestaProveedor = 200;
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (entrada, init) => {
    const url = new URL(String(entrada));
    if (url.hostname === "graph.facebook.com") {
      const cuerpo = JSON.parse(String(init?.body));
      salidas.push(cuerpo.text.body);
      return Response.json({ messages: [{ id: `wamid.saliente.${randomUUID()}` }] });
    }
    if (url.hostname !== "generativelanguage.googleapis.com") throw new Error("Destino ajeno al proveedor BYOK");
    credencialesVistas.push(new Headers(init?.headers).get("x-goog-api-key")!);
    cuerpos.push(String(init?.body));
    if (credencialesVistas.at(-1) === secretos[1]) return Response.json({}, { status: 403 });
    if (respuestaProveedor !== 200) return Response.json({}, { status: respuestaProveedor });
    const mensaje = JSON.parse(JSON.parse(String(init?.body)).contents[0].parts[0].text).mensaje;
    const lectura = { intencion: mensaje === "Hola" ? "hola" : "servicios", servicio: null, barbero: null,
      fecha: null, hora: null, franja: null, introduccion: "¡Claro, con gusto!" };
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
    await registrarModulos(app, {
      db, logger, cola: { encolar: async () => {}, procesar: async () => {} },
      entorno: cargarEntorno({
        DATABASE_URL: url.href, URL_PANEL_ADMIN: origen, URL_FRONTEND: "https://web.example.invalid",
        WHATSAPP_IA_CLAVE_MAESTRA: "ef".repeat(32), WHATSAPP_IA_DATOS_REALES: "true",
        WHATSAPP_IA_PROVEEDOR: "openai", OPENAI_API_KEY: "global-ficticia-nunca-usada",
        WHATSAPP_APP_SECRET: appSecret, WHATSAPP_TOKEN_VERIFICACION: "verificacion-ficticia",
        SECRETO_ENLACES: "secreto-ficticio-only-para-pruebas-locales",
      }),
    });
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
    for (const ruta of ["", "/eliminar", "/probar", "/simular", "/aprobar"]) {
      expect((await post(a, ruta, duenoA, { ...conf, version: 0, clave: secretos[0] })).statusCode).toBe(403);
    }
    expect((await post(a, "", { ...superadmin, origin: "https://otro.example.invalid" }, { ...conf, version: 0 })).statusCode).toBe(403);
    expect((await post(a, "", superadmin, { ...conf, modelo: MODELOS_IA.openai, version: 0 })).statusCode).toBe(400);
    expect((await post(a, "", superadmin, { ...conf, version: 0, clave: secretos[0], solicitudesMes: 3 })).statusCode).toBe(204);
    expect((await post(b, "", superadmin, { ...conf, version: 0, clave: secretos[1] })).statusCode).toBe(204);
    expect((await post(a, "", superadmin, { ...conf, version: 0 })).statusCode).toBe(409);
    const cfgA = await db.configuracionIaWhatsapp.findUniqueOrThrow({ where: { barberiaId: a } });
    expect(cfgA.claveCifrada).toMatch(/^v1\./);
    expect(cfgA.claveCifrada).not.toContain(secretos[0]);
    const lectura = await app.inject({ url: base(a), headers: superadmin });
    expect(lectura.json()).toMatchObject({ configuracion: { promptPersonalizado: conf.promptPersonalizado } });
    expect(lectura.body).not.toContain("claveCifrada");
    expect(lectura.body).not.toContain(secretos[0]);
    expect(lectura.headers["cache-control"]).toBe("no-store");

    const hola = async (i: number) => {
      const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{
        field: "messages", value: { metadata: { phone_number_id: `987654321234${i}` },
          contacts: [{ wa_id: "15915550120", profile: { name: "Nombre ficticio cliente" } }],
          messages: [{ id: `wamid.${randomUUID()}`, from: "15915550120", type: "text", timestamp: `${Math.floor(Date.now() / 1000)}`,
            text: { body: "Hola" } }],
        },
      }] }] });
      const r = await app.inject({ method: "POST", url: "/api/whatsapp/webhook", payload: body,
        headers: { "content-type": "application/json", "x-hub-signature-256": `sha256=${createHmac("sha256", appSecret).update(body).digest("hex")}` } });
      expect(r.statusCode).toBe(200);
    };
    await hola(0);
    expect(credencialesVistas).toHaveLength(0);
    expect((await post(a, "/probar", superadmin, { version: 1 })).json()).toMatchObject({ ok: true });
    expect((await post(a, "/probar", superadmin, { version: 1 })).statusCode).toBe(429);
    expect((await post(b, "/probar", superadmin, { version: 1 })).json()).toMatchObject({ ok: false, error: "credencial" });
    expect(cuerpos[0]).toContain("Corte ficticio");
    expect(cuerpos[0]).not.toContain("Asistente ficticio");
    expect((await post(a, "/aprobar", duenoA, { version: 1, aprobar: true })).statusCode).toBe(403);
    expect((await post(a, "/aprobar", superadmin, { version: 1, aprobar: true })).statusCode).toBe(204);
    await hola(0);
    expect(salidas.at(-1)).toMatch(/¡Claro, con gusto! Soy Asistente ficticio/);
    expect(cuerpos.at(-1)).not.toContain("15915550120");
    expect(cuerpos.at(-1)).not.toContain("Nombre ficticio cliente");
    expect(JSON.parse(JSON.parse(cuerpos.at(-1)!).contents[0].parts[0].text).estilo).toMatchObject({ guiaDeCortesia: conf.promptPersonalizado });
    expect(JSON.parse(cuerpos.at(-1)!).systemInstruction.parts[0].text).not.toContain(conf.promptPersonalizado);

    respuestaProveedor = 429;
    await hola(0);
    expect(salidas.at(-1)).toContain("bienvenida");
    await hola(0);
    await hola(1);
    expect(credencialesVistas).toEqual([secretos[0], secretos[1], secretos[0], secretos[0]]);
    const vista = await app.inject({ url: base(a), headers: superadmin });
    expect(vista.json()).toMatchObject({ configuracion: { pausada: true }, consumo: { mes: { solicitudes: 3, fallos: 1, ultimoError: "429" } } });
    await db.configuracionIaWhatsapp.update({ where: { barberiaId: a }, data: { bloqueoHasta: null } });
    await hola(0);
    expect(credencialesVistas).toHaveLength(4); // Se acabó la cuota mensual, incluso sin la pausa.
    expect((await post(a, "", superadmin, { ...conf, version: 2, clave: "clave-ficticia-de-reemplazo" })).statusCode).toBe(204);
    expect(await db.configuracionIaWhatsapp.findUniqueOrThrow({ where: { barberiaId: a } })).toMatchObject({ verificada: false, datosReales: false });
    expect((await post(a, "/eliminar", superadmin, { version: 3 })).statusCode).toBe(204);
    expect(await db.configuracionIaWhatsapp.findUniqueOrThrow({ where: { barberiaId: a } })).toMatchObject({ claveCifrada: null, activa: false });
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
