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
    await registrarModulos(app, {
      db, cola: { encolar, procesar: async () => {} }, logger,
      entorno: cargarEntorno({
        DATABASE_URL: url.href, URL_FRONTEND: "https://reservas.example.invalid",
        SECRETO_ENLACES: "secreto-ficticio-de-integracion-local", NODE_ENV: "development",
        DEEPSEEK_API_KEY: "ficticia-deepseek", OPENAI_API_KEY: "ficticia-openai", WHATSAPP_IA_SOLICITUDES_DIA: "2",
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
  } finally {
    await app.close();
    await db.reserva.deleteMany({ where: { barberiaId: { in: barberias } } });
    await db.barberia.deleteMany({ where: { id: { in: barberias } } });
    await db.$disconnect();
    vi.unstubAllGlobals();
  }
}, 25_000);
