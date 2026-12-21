import { randomUUID } from "node:crypto";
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
    await db.servicio.create({ data: { barberiaId: barberia.id, nombre: "Corte de prueba", precioCentavos: 4000, duracionMin: 30,
      barberos: { create: { barberoId: barbero.id } },
    } });
    await db.administrador.create({ data: {
      correo, nombre: "Dueño de prueba", rol: "DUENO", barberiaId: barberia.id,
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
    const headers = { "x-panel": "1", cookie: login.headers["set-cookie"]!.toString().split(";")[0]! };
    const base = `/api/admin/barberias/${barberia.id}/whatsapp`;
    expect((await app.inject({ url: `/api/admin/barberias/${otra.id}/whatsapp`, headers })).statusCode).toBe(403);
    expect((await app.inject({ method: "PUT", url: `${base}/conexion`, headers, payload: {} })).statusCode).toBe(403);
    const ajuste = await app.inject({ method: "PUT", url: base, headers, payload: { ...AJUSTES_WHATSAPP, chatbot: true } });
    expect(ajuste.statusCode, ajuste.body).toBe(200);
    expect((await app.inject({ url: base, headers })).json()).toMatchObject({ estado: "pendiente", simuladorDisponible: true, ajustes: { chatbot: true } });

    const sesion = randomUUID();
    const simular = async (texto: string) => {
      const r = await app.inject({ method: "POST", url: `${base}/simular`, headers, payload: { sesion, texto } });
      expect(r.statusCode, r.body).toBe(200);
      return r.json();
    };
    for (const texto of ["reservar", "1", "1", fecha, "1"]) await simular(texto);
    expect(await db.reserva.count({ where: { barberiaId: barberia.id } })).toBe(0);
    expect(await db.conversacionWhatsapp.findFirst({ where: { barberiaId: barberia.id, canal: "simulador" } }))
      .toMatchObject({ estado: { paso: "confirmar", fecha, barberoId: barbero.id, inicio: expect.any(String) } });
    expect(await simular("confirmar")).toMatchObject({ paso: "confirmar-cita" });
    expect((await simular("confirmar cita")).texto).toContain("Cita confirmada");
    expect(await db.reserva.findFirst({ where: { barberiaId: barberia.id } })).toMatchObject({ estado: "CONFIRMADA" });
    for (const texto of ["cancelar", "1", "confirmar"]) await simular(texto);
    expect(await db.reserva.findFirst({ where: { barberiaId: barberia.id } })).toMatchObject({ estado: "CANCELADA" });
    const conexiones = new ConexionesWhatsappPrisma(db);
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
    const otraHeaders = { ...metaHeaders, cookie: otraSesion.headers["set-cookie"]!.toString().split(";")[0]! };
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
    const prepararMeta = ({ ids = ["10001"], numero = phoneNumberId } = {}) => {
      fetchReal.mockResolvedValueOnce(Response.json({ access_token: "ficticio-negocio" }))
        .mockResolvedValueOnce(Response.json({ data: {
          app_id: "12121", is_valid: true, scopes: permisos,
          granular_scopes: permisos.map((scope) => ({ scope, target_ids: ids })),
        } }));
      if (ids.includes("10001")) {
        fetchReal.mockResolvedValueOnce(Response.json({ data: [{ id: numero }] }));
        if (numero === phoneNumberId) fetchReal.mockResolvedValueOnce(Response.json({
          id: numero, display_phone_number: "+1 202 555 0101", status: "PENDING",
        }));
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
    fetchReal.mockResolvedValueOnce(Response.json({ success: true })).mockResolvedValueOnce(Response.json({ success: true }));
    const ambas = await Promise.all([completar(estado, "codigo-valido"), completar(estado, "codigo-valido")]);
    expect(ambas.map((r) => r.statusCode).sort()).toEqual([204, 422]);
    expect((await completar(await iniciar(), "codigo-valido")).statusCode).toBe(422);
    const meta = await app.inject({ url: base, headers });
    expect(meta.json()).toMatchObject({ estado: "verificada", origen: "meta", wabaId: "10001" });
    expect(meta.body).not.toContain("ficticio-negocio");
    const persistida = await db.conexionWhatsapp.findUniqueOrThrow({ where: { barberiaId: barberia.id } });
    expect(persistida.tokenCifrado).toMatch(/^v1\./);
    expect(persistida.tokenCifrado).not.toContain("ficticio-negocio");
    expect(fetchReal.mock.calls.filter(([url]) => String(url).endsWith("/register"))).toHaveLength(1);
    expect(fetchReal.mock.calls.some(([url]) => String(url).endsWith("/messages"))).toBe(false);

    fetchReal.mockResolvedValueOnce(Response.json({ error: {} }, { status: 403 }));
    expect((await app.inject({ method: "DELETE", url: alta, headers: metaHeaders })).json()).toEqual({ estado: "pendiente-meta" });
    expect(await directorio.porPhoneNumberId(phoneNumberId)).toBeNull();
    expect(await directorio.porPhoneNumberId(otroNumero)).toMatchObject({ id: otra.id });
    fetchReal.mockResolvedValueOnce(Response.json({ success: true }));
    expect((await app.inject({ method: "DELETE", url: alta, headers: metaHeaders })).json()).toEqual({ estado: "desconectada" });
    expect(await db.conexionWhatsapp.findUniqueOrThrow({ where: { barberiaId: barberia.id } })).toMatchObject({ tokenCifrado: null });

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
    await db.$disconnect();
    vi.unstubAllGlobals();
  }
}, 25_000);
