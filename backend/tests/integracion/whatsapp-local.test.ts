import { createHmac, randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it, vi } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { AJUSTES_WHATSAPP } from "../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { diaSemana, fechaLocal, sumarDias } from "../../src/domain/compartido/zona-horaria.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";
import { ConexionesWhatsappPrisma } from "../../src/infrastructure/persistencia/bot-whatsapp/conexiones-whatsapp-prisma.js";
import { DirectorioBarberiasPrisma } from "../../src/infrastructure/persistencia/bot-whatsapp/directorio-barberias-prisma.js";
import { RepositorioBarberiasAdminPrisma } from "../../src/infrastructure/persistencia/barberias/repositorio-barberias-admin-prisma.js";
import { RegistroMensajesPrisma } from "../../src/infrastructure/persistencia/bot-whatsapp/registro-mensajes-prisma.js";
import { CifradoTokenWhatsapp } from "../../src/infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("persiste ajustes y reservas del simulador por tenant sin publicar ni enviar mensajes", async () => {
  const url = new URL(urlPrueba!);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || !url.pathname.startsWith("/barberhub_wa_test")) {
    throw new Error("La integración requiere una base local desechable barberhub_wa_test");
  }
  const db = crearBaseDatos(url.href);
  const logger = pino({ level: "silent" });
  const app = await crearServidor({ logger, origenesPermitidos: [], verificarBaseDatos: async () => true });
  const sufijo = randomUUID();
  const correo = `${sufijo}@example.invalid`;
  const clave = "contraseña ficticia de prueba";
  const barberias: string[] = [];
  const encolar = vi.fn(async () => {});
  const fetchReal = vi.fn<typeof fetch>().mockRejectedValue(new Error("El simulador no debe llamar a servicios externos"));
  vi.stubGlobal("fetch", fetchReal);
  try {
    const barberia = await db.barberia.create({ data: { slug: `prueba-${sufijo}`, nombre: "Barbería de prueba" } });
    barberias.push(barberia.id);
    const otra = await db.barberia.create({ data: { slug: `otra-${sufijo}`, nombre: "Otra barbería" } });
    barberias.push(otra.id);
    const fecha = sumarDias(fechaLocal(new Date(), barberia.zonaHoraria), 2);
    const barbero = await db.barbero.create({ data: { barberiaId: barberia.id, nombre: "Barbero de prueba",
      horarios: { create: { diaSemana: diaSemana(fecha), inicioMin: 540, finMin: 600 } },
    } });
    const servicio = await db.servicio.create({ data: { barberiaId: barberia.id, nombre: "Corte de prueba", precioCentavos: 4000, duracionMin: 30,
      barberos: { create: { barberoId: barbero.id } },
    } });
    await db.administrador.create({ data: {
      correo, nombre: "Superadmin de prueba", rol: "SUPERADMIN",
      hashContrasena: await new HasheadorScrypt().hashear(clave),
    } });
    const otroCorreo = `otra-${correo}`;
    await db.administrador.create({ data: {
      correo: otroCorreo, nombre: "Otro dueño", rol: "DUENO", barberiaId: otra.id,
      hashContrasena: await new HasheadorScrypt().hashear(clave),
    } });
    const origen = "https://panel.example.invalid";
    await registrarModulos(app, {
      db, cola: { encolar, procesar: async () => {} }, logger,
      entorno: cargarEntorno({
        DATABASE_URL: url.href, URL_FRONTEND: "https://reservas.example.invalid",
        SECRETO_ENLACES: "secreto-ficticio-de-integracion-local", NODE_ENV: "development",
        DEEPSEEK_API_KEY: "ficticia-deepseek", OPENAI_API_KEY: "ficticia-openai", WHATSAPP_IA_SOLICITUDES_DIA: "2",
        URL_PANEL_ADMIN: origen, WHATSAPP_SIGNUP_HABILITADO: "true",
        WHATSAPP_SIGNUP_APP_ID: "12121", WHATSAPP_SIGNUP_CONFIG_ID: "23232",
        WHATSAPP_APP_SECRET: "ficticio-app", WHATSAPP_SIGNUP_TOKEN_DEPURACION: "ficticio-debug",
        WHATSAPP_TOKEN_VERIFICACION: "ficticio-webhook", WHATSAPP_SIGNUP_CLAVE: "ab".repeat(32),
      }),
    });
    const login = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1" }, payload: { correo, contrasena: clave } });
    expect(login.statusCode, login.body).toBe(200);
    const headers = { "x-panel": "1", origin: origen, cookie: login.headers["set-cookie"]!.toString().split(";")[0]! };
    const base = `/api/admin/barberias/${barberia.id}/whatsapp`;
    expect((await app.inject({ url: `/api/admin/barberias/${otra.id}/whatsapp`, headers })).statusCode).toBe(200);
    expect((await app.inject({ method: "PUT", url: `${base}/conexion`, headers: { ...headers, origin: "https://otro.example.invalid" }, payload: {} })).statusCode).toBe(403);
    const ajuste = await app.inject({ method: "PUT", url: base, headers, payload: { ...AJUSTES_WHATSAPP, chatbot: true } });
    expect(ajuste.statusCode, ajuste.body).toBe(200);
    expect((await app.inject({ url: base, headers })).json()).toMatchObject({ estado: "pendiente", simuladorDisponible: true, ajustes: { chatbot: true } });

    const sesion = randomUUID();
    const simular = async (texto: string) => {
      const r = await app.inject({ method: "POST", url: `${base}/simular`, headers, payload: { sesion, texto } });
      expect(r.statusCode, r.body).toBe(200);
      return r.json();
    };
    expect(await simular("a cuánto sale el corte")).toMatchObject({ abrirWeb: false,
      vista: { tipoOpciones: "botones", opciones: [{ titulo: "Reservar servicio" }, { titulo: "Ver horarios" }] } });
    for (const texto of ["reservar", "1", "1", fecha, "1"]) await simular(texto);
    expect(await db.reserva.count({ where: { barberiaId: barberia.id } })).toBe(0);
    expect(await db.conversacionWhatsapp.findFirst({ where: { barberiaId: barberia.id, canal: "simulador" } }))
      .toMatchObject({ estado: { paso: "confirmar", fecha, barberoId: barbero.id, inicio: expect.any(String) } });
    await db.servicio.update({ where: { id: servicio.id }, data: { precioCentavos: 5000 } });
    expect((await simular("confirmar")).texto).toContain("Cambió el precio o la duración");
    expect(await db.reserva.count({ where: { barberiaId: barberia.id } })).toBe(0);
    for (const texto of ["reservar", "1", "1", fecha, "1"]) await simular(texto);
    expect((await simular("confirmar")).texto).toContain("quedó confirmada");
    expect(await db.reserva.findFirst({ where: { barberiaId: barberia.id } })).toMatchObject({ estado: "CONFIRMADA", precioCentavos: 5000 });
    for (const texto of ["cancelar", "1", "confirmar"]) await simular(texto);
    expect(await db.reserva.findFirst({ where: { barberiaId: barberia.id } })).toMatchObject({ estado: "CANCELADA" });
    const conexiones = new ConexionesWhatsappPrisma(db, new CifradoTokenWhatsapp(Buffer.from("ab".repeat(32), "hex")));
    const directorio = new DirectorioBarberiasPrisma(db, conexiones, () => false);
    const phoneNumberId = "10000000000001";
    const otroNumero = "10000000000002";
    const registro = new RegistroMensajesPrisma(db);
    const telefono = "+12025550101";
    await conexiones.conectar(barberia.id, { phoneNumberId, numero: telefono, wabaId: "10001", expiraEn: null }, new Date());
    await conexiones.conectar(otra.id, { phoneNumberId: otroNumero, numero: "+12025550102", wabaId: "10002", expiraEn: null }, new Date());
    expect(await directorio.porPhoneNumberId(phoneNumberId)).toMatchObject({ id: barberia.id });
    expect(await directorio.porPhoneNumberId(otroNumero)).toMatchObject({ id: otra.id });
    const entrante = {
      waMessageId: `wamid.${sufijo}`, phoneNumberId, telefono, nombrePerfil: null, recibidoEn: new Date(),
      tipo: "texto" as const, texto: "hola", botonId: null,
    };
    expect(await registro.registrarEntrante(barberia.id, entrante)).toBe(true);
    expect(await registro.registrarEntrante(barberia.id, entrante)).toBe(false);
    expect(await registro.ultimoEntrante(barberia.id, telefono, phoneNumberId)).toBeInstanceOf(Date);
    expect(await registro.ultimoEntrante(barberia.id, telefono, otroNumero)).toBeNull();
    await conexiones.revocar(barberia.id, new Date());
    expect(await directorio.porPhoneNumberId(phoneNumberId)).toBeNull();
    expect(encolar).not.toHaveBeenCalled();
    expect(fetchReal).not.toHaveBeenCalled();

    const lectura = JSON.stringify({ intencion: "servicios", servicio: null, barbero: null, fecha: null, hora: null });
    fetchReal.mockResolvedValueOnce(Response.json({
      choices: [{ finish_reason: "stop", message: { content: lectura } }], usage: { prompt_tokens: 100, completion_tokens: 20 },
    })).mockResolvedValueOnce(Response.json({
      status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: lectura }] }],
      usage: { input_tokens: 110, output_tokens: 25 },
    }));
    const conIa = async (motor: string) => {
      const r = await app.inject({ method: "POST", url: `${base}/simular`, headers,
        payload: { sesion, motor, texto: "Oye, a cuánto está un cortecito?" } });
      expect(r.statusCode, r.body).toBe(200);
      return r.json();
    };
    expect(await conIa("deepseek")).toMatchObject({ motor: "deepseek", texto: expect.stringContaining("Corte de prueba") });
    expect(await conIa("openai")).toMatchObject({ motor: "openai", texto: expect.stringContaining("Corte de prueba") });
    expect(await conIa("deepseek")).toMatchObject({ motor: "reglas", fallback: "limite" });
    expect(fetchReal.mock.calls.map(([url]) => url)).toEqual([
      "https://api.deepseek.com/chat/completions", "https://api.openai.com/v1/responses",
    ]);
    const metricas = await app.inject({ url: `${base}/simulador-ia`, headers });
    expect(metricas.json()).toMatchObject({ consumo: [
      { proveedor: "deepseek", solicitudes: 1, entrada: 100, salida: 20, reservados: 0 },
      { proveedor: "openai", solicitudes: 1, entrada: 110, salida: 25, reservados: 0 },
    ] });
    expect(await db.consumoIaWhatsapp.count({ where: { barberiaId: otra.id } })).toBe(0);

    const otraSesion = await app.inject({ method: "POST", url: "/api/admin/sesion",
      headers: { "x-panel": "1" }, payload: { correo: otroCorreo, contrasena: clave } });
    expect(otraSesion.statusCode, otraSesion.body).toBe(200);
    const metaHeaders = { ...headers, origin: origen };
    const otroDueno = { ...metaHeaders, cookie: otraSesion.headers["set-cookie"]!.toString().split(";")[0]! };
    const otraHeaders = metaHeaders;
    const alta = `${base}/alta-meta`;
    const otraAlta = `/api/admin/barberias/${otra.id}/whatsapp/alta-meta`;
    const iniciar = async () => {
      const r = await app.inject({ method: "POST", url: alta, headers: metaHeaders });
      expect(r.statusCode, r.body).toBe(200);
      return r.json<{ estado: string }>().estado;
    };
    const completar = (estado: string, codigo: string, cambios: object = {}) => app.inject({
      method: "POST", url: `${alta}/completar`, headers: metaHeaders,
      payload: { estado, codigo, phoneNumberId, wabaId: "10001", coexistencia: false, pin: "735491", ...cambios },
    });
    const permisos = ["whatsapp_business_management", "whatsapp_business_messaging"];
    const numeroGraph = (id = phoneNumberId, conectado = false) => Response.json({
      id, display_phone_number: "+1 202 555 0101", platform_type: "CLOUD_API", status: conectado ? "CONNECTED" : "PENDING",
    });
    const suscrita = () => Response.json({ data: [{ whatsapp_business_api_data: { id: "12121" } }] });
    const prepararMeta = ({ ids = ["10001"], numero = phoneNumberId, waba = "10001",
      esperado = phoneNumberId, conectado = false, token = "ficticio-negocio" } = {}) => {
      fetchReal.mockResolvedValueOnce(Response.json({ access_token: token }))
        .mockResolvedValueOnce(Response.json({ data: {
          app_id: "12121", is_valid: true, scopes: permisos,
          granular_scopes: permisos.map((scope) => ({ scope, target_ids: ids })),
        } }));
      if (ids.includes(waba)) {
        fetchReal.mockResolvedValueOnce(Response.json({ data: [{ id: numero }] }));
        if (numero === esperado) fetchReal.mockResolvedValueOnce(numeroGraph(numero, conectado));
      }
    };
    fetchReal.mockClear();
    expect((await app.inject({ method: "POST", url: alta, headers: { ...headers, origin: "https://evil.example.invalid" } })).statusCode).toBe(403);
    const estado = await iniciar();
    expect((await app.inject({ method: "POST", url: `${otraAlta}/completar`, headers: otraHeaders,
      payload: { estado, codigo: "codigo-valido", phoneNumberId, wabaId: "10001", coexistencia: false } })).statusCode).toBe(422);
    expect(fetchReal).not.toHaveBeenCalled();

    prepararMeta({ ids: ["10002"] });
    expect((await completar(await iniciar(), "codigo-sin-permiso")).statusCode).toBe(422);
    prepararMeta({ numero: otroNumero });
    expect((await completar(await iniciar(), "codigo-numero-alterado")).statusCode).toBe(422);
    prepararMeta({ ids: ["10001", "10002"] });
    const ocupado = await completar(await iniciar(), "codigo-ocupado", { wabaId: "10002" });
    expect(ocupado.statusCode).toBe(409);
    prepararMeta();
    fetchReal.mockResolvedValueOnce(numeroGraph());
    const ambas = await Promise.all([completar(estado, "codigo-valido", { pin: undefined }), completar(estado, "codigo-valido", { pin: undefined })]);
    expect(ambas.map((r) => r.statusCode).sort()).toEqual([202, 422]);
    expect(await directorio.porPhoneNumberId(phoneNumberId)).toBeNull();
    expect(await db.intentoConexionWhatsapp.findFirst({ where: { barberiaId: barberia.id, autorizacionCifrada: { not: null } } }))
      .toMatchObject({ autorizacionCifrada: expect.stringMatching(/^v1\./) });
    const reintentar = () => app.inject({ method: "POST", url: `${alta}/reintentar`, headers: metaHeaders, payload: { estado, pin: "735491" } });
    fetchReal.mockResolvedValueOnce(numeroGraph()).mockResolvedValueOnce(Response.json({ success: true }))
      .mockResolvedValueOnce(numeroGraph(phoneNumberId, true)).mockResolvedValueOnce(Response.json({ data: [] }))
      .mockResolvedValueOnce(Response.json({ success: true })).mockResolvedValueOnce(Response.json({ data: [] }));
    expect((await reintentar()).statusCode).toBe(422);
    expect(await directorio.porPhoneNumberId(phoneNumberId)).toBeNull();
    fetchReal.mockResolvedValueOnce(numeroGraph(phoneNumberId, true)).mockResolvedValueOnce(suscrita());
    expect((await reintentar()).statusCode).toBe(204);
    expect((await reintentar()).statusCode).toBe(422);
    expect((await completar(await iniciar(), "codigo-valido")).statusCode).toBe(422);
    const cancelar = await iniciar();
    expect((await app.inject({ method: "POST", url: `${alta}/cancelar`, headers: metaHeaders, payload: { estado: cancelar } })).statusCode).toBe(204);
    expect((await completar(cancelar, "codigo-cancelado")).statusCode).toBe(422);
    const vencido = await iniciar();
    await db.intentoConexionWhatsapp.updateMany({ where: { barberiaId: barberia.id, codigoHash: null },
      data: { expiraEn: new Date(0) } });
    expect((await completar(vencido, "codigo-vencido")).statusCode).toBe(422);
    const meta = await app.inject({ url: base, headers });
    expect(meta.json()).toMatchObject({ estado: "verificada", origen: "meta", wabaId: "10001", phoneNumberId });
    expect(meta.body).not.toContain("ficticio-negocio");
    const persistida = await db.conexionWhatsapp.findUniqueOrThrow({ where: { barberiaId: barberia.id } });
    expect(persistida.tokenCifrado).toMatch(/^v1\./);
    expect(persistida.tokenCifrado).not.toContain("ficticio-negocio");
    expect(fetchReal.mock.calls.filter(([url]) => String(url).endsWith("/register"))).toHaveLength(1);
    expect(fetchReal.mock.calls.some(([url]) => String(url).endsWith("/messages"))).toBe(false);

    const catalogo = `${base}/plantillas-meta`;
    const plantilla = { name: "confirmacion_cita", status: "APPROVED", language: "es", category: "UTILITY",
      parameter_format: "POSITIONAL", components: [{ type: "BODY", text: "Hola, {{1}}: {{2}}, {{3}}, {{4}}. Confirma, por favor." }] };
    fetchReal.mockResolvedValueOnce(Response.json({ data: [plantilla] }));
    expect((await app.inject({ url: catalogo, headers })).json()).toMatchObject({ plantillas: [{ nombre: plantilla.name, estado: "APPROVED", parametros: 4 }] });
    fetchReal.mockResolvedValueOnce(Response.json({ status: "PENDING" }));
    expect((await app.inject({ method: "POST", url: catalogo, headers: metaHeaders, payload: { uso: "confirmacion", nombre: "prueba_cita", idioma: "es" } })).statusCode).toBe(201);
    const asociar = () => app.inject({ method: "POST", url: `${catalogo}/asociar`, headers: metaHeaders,
      payload: { ...AJUSTES_WHATSAPP.plantillas, confirmacion: plantilla.name } });
    fetchReal.mockResolvedValueOnce(Response.json({ data: [{ ...plantilla, status: "PENDING" }] }));
    expect((await asociar()).statusCode).toBe(422);
    fetchReal.mockResolvedValueOnce(Response.json({ data: [plantilla] }));
    expect((await asociar()).statusCode).toBe(204);
    expect((await conexiones.porBarberia(barberia.id))?.ajustes.plantillas.confirmacion).toBe(plantilla.name);

    const emitir = async (field: string, value: object, cuenta = "10001") => {
      const cuerpo = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: cuenta,
        time: Math.floor(Date.now() / 1000), changes: [{ field, value }] }] });
      return app.inject({ method: "POST", url: "/api/whatsapp/webhook", payload: cuerpo, headers: {
        "content-type": "application/json", "x-hub-signature-256": `sha256=${createHmac("sha256", "ficticio-app").update(cuerpo).digest("hex")}`,
      } });
    };
    await app.inject({ method: "PUT", url: base, headers, payload: { ...AJUSTES_WHATSAPP, chatbot: true, atencionHumana: true } });
    const mensaje = { metadata: { phone_number_id: phoneNumberId }, messages: [{
      id: "wamid.autoservicio", from: "12025550177", timestamp: `${Math.floor(Date.now() / 1000)}`, type: "text", text: { body: "Hola" },
    }] };
    await emitir("messages", mensaje, "10002");
    await emitir("smb_message_echoes", mensaje);
    expect(await db.mensajeWhatsapp.count({ where: { waMessageId: "wamid.autoservicio" } })).toBe(0);
    await emitir("messages", mensaje);
    await emitir("messages", mensaje);
    expect(await db.mensajeWhatsapp.count({ where: { waMessageId: "wamid.autoservicio" } })).toBe(1);
    expect(fetchReal.mock.calls.some(([url]) => String(url).endsWith("/messages"))).toBe(false);
    await emitir("account_update", { event: "PARTNER_APP_UNINSTALLED", waba_info: { waba_id: "10001", partner_app_id: "99999" } });
    expect(await directorio.porPhoneNumberId(phoneNumberId)).not.toBeNull();
    await app.inject({ method: "PUT", url: base, headers, payload: { ...AJUSTES_WHATSAPP, chatbot: true, atencionHumana: false } });
    fetchReal.mockResolvedValueOnce(Response.json({ messages: [{ id: "wamid.autoservicio-respuesta" }] }));
    const nuevoMensaje = { ...mensaje, messages: [{ ...mensaje.messages[0], id: "wamid.autoservicio-nuevo" }] };
    await emitir("messages", nuevoMensaje);
    await emitir("messages", nuevoMensaje);
    const envios = fetchReal.mock.calls.filter(([url]) => String(url).endsWith("/messages"));
    expect(envios).toHaveLength(1);
    expect(new Headers(envios[0]?.[1]?.headers).get("authorization")).toBe("Bearer ficticio-negocio");
    expect(await db.mensajeWhatsapp.findUnique({ where: { waMessageId: "wamid.autoservicio-respuesta" } }))
      .toMatchObject({ barberiaId: barberia.id, direccion: "SALIENTE", phoneNumberId });

    fetchReal.mockResolvedValueOnce(Response.json({ error: {} }, { status: 403 }));
    expect((await app.inject({ method: "DELETE", url: alta, headers: metaHeaders })).json()).toEqual({ estado: "pendiente-meta" });
    const liberarNumero = (headersLiberar = headers, idNumero = phoneNumberId) => app.inject({
      method: "POST", url: `${base}/conexion/liberar`, headers: headersLiberar,
      payload: { phoneNumberId: idNumero, confirmar: true },
    });
    expect((await liberarNumero()).statusCode).toBe(409);
    expect(await directorio.porPhoneNumberId(phoneNumberId)).toBeNull();
    expect(await directorio.porPhoneNumberId(otroNumero)).toMatchObject({ id: otra.id });
    fetchReal.mockResolvedValueOnce(suscrita()).mockResolvedValueOnce(Response.json({ data: [{ id: phoneNumberId }] }))
      .mockResolvedValueOnce(Response.json({ success: true }));
    expect((await app.inject({ method: "DELETE", url: alta, headers: metaHeaders })).json()).toEqual({ estado: "desconectada" });
    expect(await db.conexionWhatsapp.findUniqueOrThrow({ where: { barberiaId: barberia.id } })).toMatchObject({ tokenCifrado: null });

    // Una conexión manual vigente requiere migración explícita incluso para superadmin.
    const estadoOtra = (await app.inject({ method: "POST", url: otraAlta, headers: otraHeaders })).json<{ estado: string }>().estado;
    const datosOtra = { estado: estadoOtra, codigo: "otro-negocio", phoneNumberId: otroNumero, wabaId: "10002", coexistencia: false };
    const completarOtra = (payload: object) => app.inject({ method: "POST", url: `${otraAlta}/completar`, headers: otraHeaders, payload });
    expect((await app.inject({ method: "POST", url: `${otraAlta}/completar`, headers: otroDueno,
      payload: { ...datosOtra, migrarManual: true } })).statusCode).toBe(403);
    const prepararOtra = () => prepararMeta({ ids: ["10002"], numero: otroNumero, waba: "10002", esperado: otroNumero,
      conectado: true, token: "credencial-ficticia-otra" });
    prepararOtra();
    expect((await completarOtra(datosOtra)).statusCode).toBe(409);
    expect((await conexiones.porNumero(otroNumero))?.origen).toBe("manual");
    await conexiones.revocar(otra.id, new Date());
    fetchReal.mockResolvedValueOnce(numeroGraph(otroNumero, true)).mockResolvedValueOnce(suscrita());
    expect((await app.inject({ method: "POST", url: `${otraAlta}/reintentar`, headers: otraHeaders, payload: { estado: estadoOtra } })).statusCode).toBe(204);
    expect(await conexiones.tokenActivo(otra.id, otroNumero)).toBe("credencial-ficticia-otra");
    expect(await conexiones.tokenActivo(barberia.id, otroNumero)).toBeNull();
    const reconexion = await iniciar();
    prepararMeta({ conectado: true, token: "credencial-ficticia-renovada" });
    fetchReal.mockResolvedValueOnce(numeroGraph(phoneNumberId, true)).mockResolvedValueOnce(suscrita());
    expect((await completar(reconexion, "codigo-reconexion")).statusCode).toBe(204);
    expect(await conexiones.tokenActivo(barberia.id, phoneNumberId)).toBe("credencial-ficticia-renovada");
    expect(await conexiones.tokenActivo(otra.id, otroNumero)).toBe("credencial-ficticia-otra");
    await emitir("account_update", { event: "PARTNER_APP_UNINSTALLED", waba_info: { waba_id: "10002", partner_app_id: "12121" } }, "10002");
    expect(await directorio.porPhoneNumberId(otroNumero)).toBeNull();
    expect(await conexiones.tokenActivo(otra.id, otroNumero)).toBeNull();
    expect(await conexiones.tokenActivo(barberia.id, phoneNumberId)).toBe("credencial-ficticia-renovada");
    fetchReal.mockResolvedValueOnce(suscrita()).mockResolvedValueOnce(Response.json({ data: [{ id: phoneNumberId }, { id: "123456789" }] }));
    expect((await app.inject({ method: "DELETE", url: alta, headers: metaHeaders })).json()).toEqual({ estado: "compartida" });

    const tokenManual = "token-ficticio-manual-dedicado";
    const guardarManual = (token?: string) => {
      fetchReal.mockResolvedValueOnce(numeroGraph(phoneNumberId, true))
        .mockResolvedValueOnce(Response.json({ data: [{ id: phoneNumberId }] }));
      return app.inject({ method: "PUT", url: `${base}/conexion`, headers, payload: {
        phoneNumberId, wabaId: "10001", numero: telefono, expiraEn: null, ...(token && { token }),
      } });
    };
    const manual = await guardarManual(tokenManual);
    expect(manual.statusCode, manual.body).toBe(200);
    expect(manual.json()).toMatchObject({ origen: "manual", credencialGuardada: true });
    expect(manual.body).not.toMatch(/tokenCifrado|token-ficticio-manual/);
    expect((await guardarManual()).statusCode).toBe(200);
    expect(await conexiones.tokenActivo(barberia.id, phoneNumberId)).toBe(tokenManual);
    expect((await db.conexionWhatsapp.findUniqueOrThrow({ where: { barberiaId: barberia.id } })).tokenCifrado).toMatch(/^v1\./);

    // La desvinculación detiene el envío. Liberar permite que otra barbería verifique el mismo número.
    await db.barberia.update({ where: { id: barberia.id }, data: { whatsappPhoneNumberId: phoneNumberId } });
    expect((await liberarNumero()).statusCode).toBe(409);
    expect((await liberarNumero(otroDueno)).statusCode).toBe(403);
    expect((await app.inject({ method: "DELETE", url: `${base}/conexion`, headers })).statusCode).toBe(200);
    const verificarDestino = () => app.inject({
      method: "PUT", url: `/api/admin/barberias/${otra.id}/whatsapp/conexion`, headers,
      payload: { phoneNumberId, wabaId: "10001", numero: telefono, expiraEn: null, token: "token-ficticio-para-el-destino" },
    });
    expect((await verificarDestino()).statusCode).toBe(409);
    expect((await liberarNumero(headers, otroNumero)).statusCode).toBe(409);
    const liberada = await liberarNumero();
    expect(liberada.statusCode, liberada.body).toBe(204);
    expect(await conexiones.porNumero(phoneNumberId)).toBeNull();
    expect(await conexiones.porNumeroLegado(phoneNumberId)).toBeNull();
    expect(await conexiones.porBarberia(barberia.id)).toMatchObject({ phoneNumberId: null, wabaId: null, credencialGuardada: false, ajustes: { chatbot: true } });
    expect(await db.registroAuditoria.count({ where: { barberiaId: barberia.id, accion: "whatsapp.liberar-numero" } })).toBe(1);
    fetchReal.mockResolvedValueOnce(numeroGraph(phoneNumberId, true)).mockResolvedValueOnce(Response.json({ data: [{ id: phoneNumberId }] }));
    const destino = await verificarDestino();
    expect(destino.statusCode, destino.body).toBe(200);
    expect(await directorio.porPhoneNumberId(phoneNumberId)).toMatchObject({ id: otra.id });
    expect(await conexiones.tokenActivo(barberia.id, phoneNumberId)).toBeNull();
    expect(await conexiones.tokenActivo(otra.id, phoneNumberId)).toBe("token-ficticio-para-el-destino");
    expect(await registro.ultimoEntrante(otra.id, telefono, phoneNumberId)).toBeNull();
    expect(await registro.ultimoEntrante(barberia.id, telefono, phoneNumberId)).toBeInstanceOf(Date);
    expect(await db.reserva.count({ where: { barberiaId: barberia.id } })).toBeGreaterThan(0);
    await emitir("messages", { ...mensaje, messages: [{ ...mensaje.messages[0], id: "wamid.anterior-al-traslado",
      timestamp: String(Math.floor(Date.now() / 1000) - 5) }] });
    expect(await db.mensajeWhatsapp.count({ where: { waMessageId: "wamid.anterior-al-traslado" } })).toBe(0);

    // Simula dos administradores que intentan asociar el mismo número al mismo tiempo.
    const numeroNuevo = "10000000000003";
    const datosNuevo = { phoneNumberId: numeroNuevo, numero: telefono, wabaId: "10003", expiraEn: null };
    const administracion = new RepositorioBarberiasAdminPrisma(db);
    const altas = await Promise.allSettled([
      conexiones.conectar(barberia.id, datosNuevo, new Date()),
      administracion.actualizar(otra.id, { whatsappPhoneNumberId: numeroNuevo }),
    ]);
    expect(altas.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const [dedicado, legado] = await Promise.all([conexiones.porNumero(numeroNuevo), conexiones.porNumeroLegado(numeroNuevo)]);
    expect(!!dedicado !== !!legado).toBe(true);
    if (dedicado) {
      await expect(conexiones.conectar(otra.id, datosNuevo, new Date())).rejects.toThrow("otra barbería");
    } else {
      await expect(conexiones.conectar(barberia.id, datosNuevo, new Date())).rejects.toThrow("otra barbería");
    }
  } finally {
    await app.close();
    await db.intentoConexionWhatsapp.deleteMany({ where: { barberiaId: { in: barberias } } });
    await db.reserva.deleteMany({ where: { barberiaId: { in: barberias } } });
    await db.barberia.deleteMany({ where: { id: { in: barberias } } });
    await db.administrador.deleteMany({ where: { correo } });
    await db.$disconnect();
    vi.unstubAllGlobals();
  }
}, 25_000);
