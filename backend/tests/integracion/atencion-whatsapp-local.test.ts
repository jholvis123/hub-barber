import { createHmac, randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it, vi } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { AJUSTES_WHATSAPP } from "../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { CifradoTokenWhatsapp } from "../../src/infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";
import { ProteccionChatWhatsappPrisma } from "../../src/infrastructure/persistencia/bot-whatsapp/proteccion-chat-whatsapp-prisma.js";
import { ConsumoIaPrisma } from "../../src/infrastructure/persistencia/bot-whatsapp/consumo-ia-prisma.js";
import { diaConsumoIa } from "../../src/application/bot-whatsapp/casos/interpretar-con-limites.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("serializa la atención mixta, protege la bandeja y no automatiza ni importa mensajes sin autorización", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const logger = pino({ level: "silent" });
  const panel = "https://panel.example.invalid";
  const app = await crearServidor({ logger, origenesPermitidos: [panel], verificarBaseDatos: async () => true });
  const ids: string[] = [];
  let superadminId: string | undefined;
  const claves = "ab".repeat(32);
  const firma = "secreto-de-webhook-ficticio";
  const cifrado = new CifradoTokenWhatsapp(Buffer.from(claves, "hex"));
  const aNumero = "10000091001";
  const bNumero = "10000091002";
  const envios: { token: string | null; to: string; texto: string; id: string }[] = [];
  const sync: string[] = [];
  let liberar: (() => void) | undefined;
  let avisoInicio: (() => void) | undefined;
  const inicioIa = new Promise<void>((res) => { avisoInicio = res; });
  const iaEnEspera = new Promise<void>((res) => { liberar = res; });
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (recurso, opts) => {
    const u = new URL(String(recurso));
    const datos = JSON.parse(String(opts?.body ?? "{}"));
    if (u.hostname === "generativelanguage.googleapis.com") {
      const entrada = JSON.parse(datos.contents[0].parts[0].text);
      if (entrada.mensaje === "Buenas, revisa mi turno") { avisoInicio?.(); await iaEnEspera; }
      return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({
        intencion: "hola", servicio: null, barbero: null, fecha: null, hora: null, franja: null, introduccion: "¡Buenas!",
      }) }] } }], usageMetadata: { promptTokenCount: 97, candidatesTokenCount: 31 } });
    }
    if (u.pathname.endsWith("/smb_app_data")) {
      sync.push(datos.sync_type);
      return Response.json({ request_id: "peticion-ficticia" });
    }
    if (u.pathname.endsWith("/messages")) {
      const id = `wamid.salida.${envios.length}`;
      envios.push({ token: new Headers(opts?.headers).get("Authorization"), to: datos.to ?? datos.recipient,
        texto: datos.text?.body ?? datos.interactive?.body?.text ?? "", id });
      return Response.json({ messages: [{ id }] });
    }
    if (u.pathname.endsWith("/debug_token")) return Response.json({ data: {
      app_id: "33551", is_valid: true, scopes: ["whatsapp_business_management", "whatsapp_business_messaging"],
      granular_scopes: ["whatsapp_business_management", "whatsapp_business_messaging"].map((scope) => ({ scope, target_ids: ["22551"] })),
    } });
    if (u.pathname.endsWith("/phone_numbers")) return Response.json({ data: [{ id: aNumero }] });
    if (u.pathname.endsWith(`/${aNumero}`)) return Response.json({ id: aNumero, display_phone_number: "59170000201",
      platform_type: "CLOUD_API", status: "CONNECTED", is_on_biz_app: true });
    if (u.pathname.endsWith("/subscribed_apps")) return Response.json({ data: [{ whatsapp_business_api_data: { id: "33551" } }] });
    throw new Error(`Petición de prueba inesperada: ${u.pathname}`);
  }));

  try {
    const proveedor = "gemini";
    for (const [indice, numero] of [aNumero, bNumero].entries()) {
      const barberia = await db.barberia.create({ data: { slug: `atencion-${randomUUID()}`, nombre: "Salón ficticio" } });
      ids.push(barberia.id);
      await db.conexionWhatsapp.create({ data: {
        barberiaId: barberia.id, phoneNumberId: numero, wabaId: `2255${indice + 1}`, origen: "meta", coexistencia: true,
        verificadaEn: new Date(Date.now() - 120_000), coexistenciaAceptadaEn: new Date(Date.now() - 120_000),
        numero: `+5917000020${indice + 1}`, tokenCifrado: cifrado.cifrar(`token-ficticio-${indice}`, `${barberia.id}:${numero}`),
        sincronizacionCoex: { contactos: "no-autorizada", historial: "pendiente" },
        ajustes: { ...AJUSTES_WHATSAPP, chatbot: true, modalidad: "mixta", pausaMinutos: 15 },
      } });
      await db.configuracionIaWhatsapp.create({ data: { barberiaId: barberia.id, proveedor, activa: true,
        credenciales: { create: { proveedor, modelo: "gemini-3.5-flash-lite", datosReales: true, verificada: true,
          claveCifrada: cifrado.cifrar("ia-ficticia", `ia-whatsapp:${barberia.id}:gemini:gemini-3.5-flash-lite`) } } } });
    }
    await registrarModulos(app, { db, logger, cola: { encolar: async () => {}, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_FRONTEND: "https://web.example.invalid", URL_PANEL_ADMIN: panel,
        WHATSAPP_APP_SECRET: firma, WHATSAPP_TOKEN_VERIFICACION: "verificacion-ficticia", WHATSAPP_SIGNUP_APP_ID: "33551",
        WHATSAPP_SIGNUP_CLAVE: claves, WHATSAPP_IA_CLAVE_MAESTRA: claves, WHATSAPP_IA_DATOS_REALES: "true",
        SECRETO_ENLACES: "secreto-ficticio-de-prueba-local" }) });
    const [a, b] = ids as [string, string];
    const login = async (rol: "DUENO" | "CAJERO" | "BARBERO" | "SUPERADMIN", barberiaId?: string) => {
      const correo = `${randomUUID()}@example.invalid`;
      const contrasena = "contraseña ficticia de prueba";
      const barbero = rol === "BARBERO" ? await db.barbero.create({ data: { barberiaId: barberiaId!, nombre: "Barbero ficticio" } }) : null;
      const cuenta = await db.administrador.create({ data: { barberiaId: barbero ? undefined : barberiaId, barberoId: barbero?.id, correo, nombre: "Operador ficticio", rol,
        hashContrasena: await new HasheadorScrypt().hashear(contrasena) } });
      if (rol === "SUPERADMIN") superadminId = cuenta.id;
      const r = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1" }, payload: { correo, contrasena } });
      expect(r.statusCode).toBe(200);
      return { "x-panel": "1", origin: panel, cookie: String(r.headers["set-cookie"]).split(";")[0]! };
    };
    const ownerA = await login("DUENO", a);
    const ownerB = await login("DUENO", b);
    const cajaA = await login("CAJERO", a);
    const barberoA = await login("BARBERO", a);
    const superadmin = await login("SUPERADMIN");
    const base = (id: string) => `/api/admin/barberias/${id}/whatsapp`;
    const bandeja = `${base(a)}/bandeja`;
    const post = (ruta: string, payload: object, headers = ownerA) => app.inject({ method: "POST", url: ruta, headers, payload });
    const protegidas = [
      ["GET", ""], ["PUT", ""], ["PUT", "/conexion"], ["DELETE", "/conexion"], ["POST", "/verificar"],
      ["POST", "/alta-meta"], ["POST", "/alta-meta/completar"], ["POST", "/alta-meta/reintentar"],
      ["POST", "/alta-meta/cancelar"], ["DELETE", "/alta-meta"], ["POST", "/alta-meta/sincronizacion"],
      ["GET", "/plantillas-meta"], ["POST", "/plantillas-meta"], ["POST", "/plantillas-meta/asociar"],
      ["GET", "/simulador-ia"], ["POST", "/simular"], ["GET", "/ia"], ["POST", "/ia"], ["POST", "/ia/eliminar"],
      ["POST", "/ia/probar"], ["POST", "/ia/aprobar"],
    ] as const;
    for (const headers of [ownerA, cajaA, barberoA]) {
      for (const [method, ruta] of protegidas) {
        expect((await app.inject({ method, url: `${base(a)}${ruta}`, headers })).statusCode, `${method} ${ruta}`).toBe(403);
      }
    }
    expect((await app.inject({ url: bandeja, headers: cajaA })).statusCode).toBe(200);
    expect((await app.inject({ url: `${base(b)}/bandeja`, headers: cajaA })).statusCode).toBe(403);
    expect((await app.inject({ url: bandeja, headers: barberoA })).statusCode).toBe(403);
    const ahora = () => Math.floor(Date.now() / 1000);
    const emitir = (field: string, datos: object, otro = false, fecha = ahora(), firmar = true) => {
      const value = { ...datos, metadata: { phone_number_id: otro ? bNumero : aNumero, display_phone_number: otro ? "59170000202" : "59170000201" } };
      const cuerpo = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: otro ? "22552" : "22551", time: fecha, changes: [{ field, value }] }] });
      return app.inject({ method: "POST", url: "/api/whatsapp/webhook", payload: cuerpo, headers: { "content-type": "application/json",
        ...(firmar && { "x-hub-signature-256": `sha256=${createHmac("sha256", firma).update(cuerpo).digest("hex")}` }) } });
    };
    const cliente = "59170000255", otroCliente = "59170000256";
    const entrante = (id: string, texto: string, desde = cliente, otro = false, bsuid?: string) => emitir("messages", { messages: [
      { id, from: desde || undefined, from_user_id: bsuid, timestamp: `${ahora()}`, type: "text", text: { body: texto } },
    ] }, otro);
    const eco = (id: string, fecha = ahora()) => emitir("smb_message_echoes", { message_echoes: [
      { id, from: "59170000201", to: cliente, timestamp: `${fecha}`, type: "text", text: { body: "Te atiendo desde el celular." } },
    ] });
    expect((await emitir("messages", {}, false, ahora(), false)).statusCode).toBe(401);
    expect((await entrante("wamid.primero", "Hola")).statusCode).toBe(200);
    expect(envios[0]).toMatchObject({ token: "Bearer token-ficticio-0", to: cliente, texto: expect.stringContaining("Te damos la bienvenida") });
    // Web primero: el saludo trae la tarjeta con «Reservar en la web» y debajo las opciones.
    expect(envios[1]?.texto).toContain("¿O prefieres que te cuente algo antes?");
    const esperando = entrante("wamid.en-espera", "Buenas, revisa mi turno");
    await inicioIa;
    expect((await eco("wamid.eco")).statusCode).toBe(200);
    liberar?.();
    await esperando;
    expect(envios).toHaveLength(2);
    await eco("wamid.eco");
    await entrante("wamid.otro-cliente", "Hola", otroCliente);
    await entrante("wamid.otra-barberia", "Hola", cliente, true);
    expect(envios.map((e) => e.token)).toEqual([...Array(4).fill("Bearer token-ficticio-0"), "Bearer token-ficticio-1", "Bearer token-ficticio-1"]);
    expect(await db.mensajeWhatsapp.count({ where: { waMessageId: "wamid.eco" } })).toBe(1);
    expect((await app.inject({ url: bandeja, headers: ownerB })).statusCode).toBe(403);
    const filas = (await app.inject({ url: bandeja, headers: ownerA })).json<{ hilos: { id: string; cliente: string; pausada: boolean }[] }>().hilos;
    const hilo = filas.find((h) => h.cliente === `+${cliente}`)!;
    expect(hilo.pausada).toBe(true);
    expect(filas.find((h) => h.cliente === `+${otroCliente}`)?.pausada).toBe(false);
    expect((await app.inject({ url: `${base(b)}/bandeja/${hilo.id}`, headers: ownerB })).statusCode).toBe(404);

    await post(`${bandeja}/${hilo.id}/atencion`, { accion: "reanudar" });
    await eco("wamid.eco-viejo", ahora() - 25);
    await entrante("wamid.reanuda", "Hola");
    const r = envios.length - 5; // cuántos mensajes manda el saludo al reanudar
    expect(envios.length).toBeGreaterThanOrEqual(7);
    // El guion responde que avisó al equipo y después deja la conversación en la bandeja.
    await entrante("wamid.pide-humano", "Quiero hablar con mi barbero");
    expect(envios).toHaveLength(6 + r);
    expect(envios[5 + r]!.texto).toContain("le avisé al equipo");
    expect((await app.inject({ url: `${bandeja}/pendientes`, headers: ownerA })).json()).toEqual({ cantidad: 1 });
    // Si vuelve a escribir mientras espera, se le dice una sola vez que el equipo ya sabe y cómo volver al asistente.
    await entrante("wamid.tras-pedir", "Hola");
    expect(envios).toHaveLength(7 + r);
    expect(envios[6 + r]!.texto).toContain("escribe *menú*");
    await entrante("wamid.tras-pedir-2", "Hola??");
    expect(envios).toHaveLength(7 + r);
    const manual = { operacion: randomUUID(), texto: "Te respondo desde el panel." };
    const resultados = await Promise.all([post(`${bandeja}/${hilo.id}/responder`, manual), post(`${bandeja}/${hilo.id}/responder`, manual)]);
    expect(resultados.map((r) => r.statusCode)).toEqual([204, 204]);
    expect(envios).toHaveLength(8 + r);
    await emitir("messages", { statuses: [{ id: envios[7 + r]!.id, status: "read" }] });
    await emitir("messages", { statuses: [{ id: envios[7 + r]!.id, status: "sent" }] });
    const detalle = (await app.inject({ url: `${bandeja}/${hilo.id}`, headers: ownerA })).json();
    expect(detalle.mensajes).toEqual(expect.arrayContaining([expect.objectContaining({ origen: "humano-panel", estado: "read" }),
      expect.objectContaining({ origen: "humano-app", texto: "Te atiendo desde el celular." })]));
    expect(detalle.hilo.humana).toBe(true);
    expect((await app.inject({ url: `${bandeja}/pendientes`, headers: ownerA })).json()).toEqual({ cantidad: 0 });
    await db.hiloWhatsapp.update({ where: { id: hilo.id }, data: { pausaHasta: new Date(Date.now() - 1000) } });
    await entrante("wamid.humana-no-expira", "Hola");
    expect(envios).toHaveLength(8 + r);
    expect((await post(`${bandeja}/${hilo.id}/atencion`, { accion: "reanudar" })).statusCode).toBe(204);
    expect((await post(`${bandeja}/${hilo.id}/atencion`, { accion: "pausar", minutos: 60 }, cajaA)).statusCode).toBe(204);
    const pausa = await db.hiloWhatsapp.findUniqueOrThrow({ where: { id: hilo.id } });
    expect(pausa.humana).toBe(false);
    expect(pausa.pausaHasta!.getTime()).toBeGreaterThan(Date.now() + 59 * 60_000);
    await db.hiloWhatsapp.update({ where: { id: hilo.id }, data: { pausaHasta: new Date(Date.now() - 1000) } });
    await entrante("wamid.expirada", "Hola");
    expect(envios).toHaveLength(8 + r);

    const bsuid = "BO.123456789012345";
    await entrante("wamid.bsuid", "Hola", "", false, bsuid);
    expect(envios.at(-1)?.to).toBe(bsuid);
    await entrante("wamid.bsuid-y-telefono", "Hola", otroCliente, false, bsuid);
    expect(await db.mensajeWhatsapp.findUnique({ where: { waMessageId: "wamid.bsuid" } })).toMatchObject({ telefono: `+${otroCliente}` });
    const ajustes = { ...AJUSTES_WHATSAPP, chatbot: true };
    await db.conexionWhatsapp.update({ where: { barberiaId: a }, data: { ajustes: { ...ajustes, modalidad: "manual" } } });
    const antesManual = envios.length;
    await entrante("wamid.manual-global", "Hola", otroCliente);
    expect(envios).toHaveLength(antesManual);
    await db.conexionWhatsapp.update({ where: { barberiaId: a }, data: { ajustes: { ...ajustes, modalidad: "automatica" } } });
    await db.hiloWhatsapp.update({ where: { id: hilo.id }, data: { turnosRecientes: [], incidentesRecientes: [], avisoLimiteEn: null, pausaAbusoHasta: null, consultasIa: 0 } }); // Empieza otra ventana de atención.
    await eco("wamid.eco-modo-auto");
    await entrante("wamid.automa-global", "Hola");
    // Un saludo empieza una conversación nueva: la bienvenida con sus opciones.
    const trasSaludo = envios.length;
    expect(trasSaludo).toBeGreaterThan(antesManual);
    expect(envios.at(-1)?.texto).toContain("¿O prefieres que te cuente algo antes?");
    const guardado = await app.inject({ method: "PUT", url: base(a), headers: superadmin,
      payload: { ...ajustes, modalidad: "automatica", botHabilitado: false, recordatorios: false } });
    expect(guardado.statusCode, guardado.body).toBe(200);
    await entrante("wamid.automatizacion-desactivada", "Hola");
    expect(envios).toHaveLength(trasSaludo);
    expect((await post(`${bandeja}/${hilo.id}/responder`, { operacion: randomUUID(), texto: "Respuesta de caja." }, cajaA)).statusCode).toBe(204);
    expect(envios.at(-1)?.texto).toBe("Respuesta de caja.");
    expect(await db.registroAuditoria.findFirst({ where: { barberiaId: a, accion: "whatsapp.configurar" } })).not.toBeNull();

    // Un envío repetido no cuenta como otra infracción ni produce otra respuesta.
    const exceso = "x".repeat(1001);
    const entradaLarga = () => entrante("wamid.longitud-seguridad", exceso, "59170000981");
    await entradaLarga();
    await entradaLarga();
    const medidas = (await app.inject({ url: `${base(a)}/ia`, headers: superadmin })).json().consumo.seguridad;
    expect(medidas).toContainEqual({ motivo: "longitud", total: 1 });
    expect(await db.mensajeWhatsapp.findUnique({ where: { waMessageId: "wamid.longitud-seguridad" } }))
      .toMatchObject({ contenido: { texto: "[Mensaje demasiado largo]" } });

    const historico = (id: string) => emitir("history", { history: [{ metadata: { progress: 100 }, threads: [{
      id: "59170000301", messages: [{ id, from: "59170000301", timestamp: `${ahora() - 3600}`, type: "text", text: { body: "Antes de conectar" } }],
    }] }] });
    await historico("wamid.no-autorizado");
    expect(await db.mensajeWhatsapp.count({ where: { waMessageId: "wamid.no-autorizado" } })).toBe(0);
    expect((await post(`${base(a)}/alta-meta/sincronizacion`, { accion: "iniciar" }, superadmin)).statusCode).toBe(204);
    expect(sync).toEqual(["history"]);
    expect((await historico("wamid.historico")).statusCode).toBe(200);
    expect(await db.mensajeWhatsapp.count({ where: { origenAtencion: "historial", barberiaId: a } })).toBe(1);
    const historial = await db.hiloWhatsapp.findFirstOrThrow({ where: { barberiaId: a, destinatario: "+59170000301" } });
    expect((await post(`${bandeja}/${historial.id}/responder`, { operacion: randomUUID(), texto: "Fuera de ventana" })).statusCode).toBe(422);
    expect((await post(`${base(a)}/alta-meta/sincronizacion`, { accion: "retirar" }, superadmin)).statusCode).toBe(204);
    await historico("wamid.consentimiento-retirado");
    expect(await db.mensajeWhatsapp.count({ where: { waMessageId: "wamid.consentimiento-retirado" } })).toBe(0);
    const contacto = (action: "add" | "remove", timestamp: number) => emitir("smb_app_state_sync", { state_sync: [{
      type: "contact", action, metadata: { timestamp: String(timestamp) },
      contact: { phone_number: cliente, ...(action === "add" && { full_name: "Contacto ficticio" }) },
    }] });
    await contacto("add", ahora() - 10);
    expect(await db.contactoCoexistencia.count({ where: { barberiaId: a } })).toBe(0);
    await db.conexionWhatsapp.update({ where: { barberiaId: a },
      data: { sincronizacionCoex: { contactos: "pendiente", historial: "no-autorizada" } } });
    expect((await post(`${base(a)}/alta-meta/sincronizacion`, { accion: "iniciar" }, superadmin)).statusCode).toBe(204);
    expect(sync).toEqual(["history", "smb_app_state_sync"]);
    expect((await contacto("add", ahora() - 10)).statusCode).toBe(200);
    expect((await app.inject({ url: `${bandeja}/${hilo.id}`, headers: ownerA })).json().hilo.cliente).toBe("Contacto ficticio");
    await contacto("remove", ahora());
    await contacto("add", ahora() - 10);
    expect((await app.inject({ url: `${bandeja}/${hilo.id}`, headers: ownerA })).json().hilo.cliente).toBe(`+${cliente}`);
    await db.conexionWhatsapp.update({ where: { barberiaId: a },
      data: { sincronizacionCoex: { contactos: "recibiendo", historial: "solicitada" } } });
    const negativa = JSON.stringify({ messaging_product: "whatsapp", metadata: { phone_number_id: aNumero },
      history: [{ errors: [{ code: 2593109 }] }] });
    expect((await app.inject({ method: "POST", url: "/api/whatsapp/webhook", payload: negativa, headers: {
      "content-type": "application/json", "x-hub-signature-256": `sha256=${createHmac("sha256", firma).update(negativa).digest("hex")}`,
    } })).statusCode).toBe(200);
    expect((await db.conexionWhatsapp.findUniqueOrThrow({ where: { barberiaId: a } })).sincronizacionCoex)
      .toEqual({ contactos: "recibiendo", historial: "rechazada" });

    const ciclo = ahora() + 1;
    await emitir("account_update", { event: "ACCOUNT_OFFBOARDED" }, false, ciclo);
    expect(await db.conexionWhatsapp.findUniqueOrThrow({ where: { barberiaId: a } })).toMatchObject({ suspendidaMetaEn: expect.any(Date), tokenCifrado: expect.any(String) });
    await emitir("account_update", { event: "ACCOUNT_RECONNECTED" }, false, ciclo + 1);
    expect(await db.conexionWhatsapp.findUniqueOrThrow({ where: { barberiaId: a } })).toMatchObject({ suspendidaMetaEn: null });
  } finally {
    liberar?.();
    vi.unstubAllGlobals();
    await app.close();
    await db.registroAuditoria.deleteMany({ where: { barberiaId: { in: ids } } });
    await db.barberia.deleteMany({ where: { id: { in: ids } } });
    if (superadminId) await db.administrador.delete({ where: { id: superadminId } });
    await db.$disconnect();
  }
}, 25_000);

it.skipIf(!urlPrueba)("aplica concurrencia, ventana móvil, pausa y cupos atómicos desde dos conexiones PostgreSQL", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  const db = crearBaseDatos(url.href);
  const dbOtraInstancia = crearBaseDatos(url.href);
  const repos = [new ProteccionChatWhatsappPrisma(db), new ProteccionChatWhatsappPrisma(dbOtraInstancia)] as const;
  const consumo = [new ConsumoIaPrisma(db), new ConsumoIaPrisma(dbOtraInstancia)] as const;
  const ids: string[] = [];
  try {
    for (const nombre of ["A", "B"]) {
      const fila = await db.barberia.create({ data: { slug: `proteccion-${randomUUID()}`, nombre } });
      ids.push(fila.id);
    }
    const [a, b] = ids as [string, string];
    const clave = { barberiaId: a, phoneNumberId: "1234567", destinatario: "+12025550101" };
    const ahora = new Date();
    const instante = (ms: number) => new Date(+ahora + ms);
    const concurrentes = await Promise.all(repos.map((repo) => repo.admitir(clave, 40, ahora)));
    const tomada = concurrentes.find((r) => "operacion" in r)!;
    expect(concurrentes.filter((r) => "operacion" in r)).toHaveLength(1);
    expect(concurrentes).toContainEqual({ motivo: "concurrencia", avisar: false });
    expect(await repos[1].vigente(clave, tomada.operacion, ahora)).toBe(true);
    await repos[0].liberar(clave, tomada.operacion);
    for (let i = 1; i <= 4; i++) {
      const admision = await repos[i % 2]!.admitir(clave, 1000, instante(i));
      if (!("operacion" in admision)) throw new Error("Se esperaba admisión hasta cinco mensajes.");
      await repos[1].liberar(clave, admision.operacion);
    }
    expect(await repos[1].admitir(clave, 20, instante(5))).toEqual({ motivo: "frecuencia", avisar: true });
    expect(await repos[0].admitir(clave, 1001, instante(6))).toEqual({ motivo: "longitud", avisar: false });
    expect(await repos[1].admitir(clave, 40, instante(60_000))).toEqual({ motivo: "pausa", avisar: false });
    const nuevo = await repos[1].admitir(clave, 30, instante(900_006));
    if (!("operacion" in nuevo)) throw new Error("La pausa debió terminar tras 15 minutos.");
    expect(await repos[0].resumen(a, diaConsumoIa(ahora))).toEqual(expect.arrayContaining([
      { motivo: "frecuencia", total: 1 }, { motivo: "abuso", total: 1 }, { motivo: "pausa", total: 1 },
    ]));
    const dia = diaConsumoIa(ahora);
    const turno = { barberiaId: a, dia, proveedor: "gemini" as const, reservaTokens: 10,
      cliente: { clave, operacion: nuevo.operacion, limite: 30 } };
    const cupo = { solicitudes: 100, tokens: 3000, mes: { solicitudes: 100, tokens: 3000 } };
    // Dos instancias intentando reservar el último cupo de un mismo cliente.
    await db.hiloWhatsapp.update({
      where: { barberiaId_phoneNumberId_destinatario: clave }, data: { diaIa: dia, consultasIa: 29 },
    });
    expect((await Promise.all(consumo.map((repo) => repo.reservar(turno, cupo)))).sort()).toEqual([false, true]);
    expect((await db.hiloWhatsapp.findUniqueOrThrow({ where: { barberiaId_phoneNumberId_destinatario: clave } })).consultasIa).toBe(30);
    expect((await Promise.all(repos.map((repo) => repo.avisarCupo(clave, nuevo.operacion, instante(900_007))))).sort()).toEqual([false, true]);
    const otra = { ...clave, barberiaId: b };
    const admitida = await repos[1].admitir(otra, 20, ahora);
    if (!("operacion" in admitida)) throw new Error("Los límites de otra barbería no deben aplicarse.");
    expect(await consumo[1].reservar({ ...turno, barberiaId: b, cliente: { ...turno.cliente, operacion: admitida.operacion, clave: otra } },
      { ...cupo, mes: { solicitudes: 0, tokens: 3000 } })).toBe(false);
    expect(await consumo[1].reservar({ ...turno, barberiaId: b, cliente: { ...turno.cliente, operacion: admitida.operacion, clave: otra } },
      cupo)).toBe(true);
    expect(await repos[1].resumen(b, dia)).toEqual([{ motivo: "cuota-barberia", total: 1 }]);
  } finally {
    await db.barberia.deleteMany({ where: { id: { in: ids } } });
    await dbOtraInstancia.$disconnect();
    await db.$disconnect();
  }
}, 25_000);
