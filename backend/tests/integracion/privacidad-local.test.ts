import { randomUUID } from "node:crypto";
import pino from "pino";
import { expect, it } from "vitest";
import { registrarModulos } from "../../src/api/composicion/contenedor.js";
import { crearServidor } from "../../src/api/http/compartido/servidor.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";
import { crearBaseDatos } from "../../src/infrastructure/persistencia/prisma.js";
import { HasheadorScrypt } from "../../src/infrastructure/seguridad/hasheador-scrypt.js";

const urlPrueba = process.env.BARBERHUB_TEST_DATABASE_URL;

it.skipIf(!urlPrueba)("tramita una solicitud sin cruzar barberías, sin filtrar datos y sin borrar registros", async () => {
  const url = new URL(urlPrueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se exige una base local desechable");
  const db = crearBaseDatos(url.href);
  const logger = pino({ level: "silent" });
  const web = "https://web.example.invalid";
  const panel = "https://panel.example.invalid";
  const app = await crearServidor({ logger, origenesPermitidos: [web, panel], verificarBaseDatos: async () => true });
  const sufijo = randomUUID();
  const telefono = "+15915550100";
  const solicitudes: string[] = [];
  const barberias: string[] = [];
  const cuentas: string[] = [];
  try {
    const a = await db.barberia.create({ data: { slug: `priva-${sufijo}`, nombre: "Prueba Privacidad A" } });
    barberias.push(a.id);
    const b = await db.barberia.create({ data: { slug: `privb-${sufijo}`, nombre: "Prueba Privacidad B" } });
    barberias.push(b.id);
    const secreto = "contraseña ficticia para la prueba";
    const hash = await new HasheadorScrypt().hashear(secreto);
    const conexion = async (rol: "SUPERADMIN" | "DUENO") => {
      const correo = `${rol.toLowerCase()}-${sufijo}@example.invalid`;
      const fila = await db.administrador.create({ data: {
        nombre: rol, correo, rol, hashContrasena: hash, barberiaId: rol === "DUENO" ? b.id : null,
      } });
      cuentas.push(fila.id);
      const r = await app.inject({ method: "POST", url: "/api/admin/sesion", headers: { "x-panel": "1" }, payload: { correo, contrasena: secreto } });
      expect(r.statusCode, r.body).toBe(200);
      return { "x-panel": "1", origin: panel, cookie: String(r.headers["set-cookie"]).split(";")[0]! };
    };
    await registrarModulos(app, {
      db, logger, cola: { encolar: async () => {}, procesar: async () => {} },
      entorno: cargarEntorno({ DATABASE_URL: url.href, URL_FRONTEND: web, URL_PANEL_ADMIN: panel, SECRETO_ENLACES: "secreto-local-de-integracion-privacidad" }),
    });
    const superadmin = await conexion("SUPERADMIN");
    const dueno = await conexion("DUENO");
    const base = "/api/privacidad";
    const admin = "/api/admin/privacidad/solicitudes";
    const datos = { tipo: "eliminacion", contacto: telefono, descripcion: "Quiero revisar la eliminación de mis datos.", slug: a.slug };
    const post = (ruta: string, payload: object, origin = web) => app.inject({
      method: "POST", url: `${base}/${ruta}`, headers: { origin }, payload,
    });
    expect((await post("solicitudes", datos, "https://otro.example.invalid")).statusCode).toBe(403);
    expect((await post("solicitudes", { ...datos, sitio: "bot" })).statusCode).toBe(422);
    const creada = await post("solicitudes", datos);
    expect(creada.statusCode, creada.body).toBe(201);
    const { codigo } = creada.json<{ codigo: string }>();
    const segunda = await post("solicitudes", { ...datos, slug: b.slug, descripcion: "Caso de otra barbería." });
    expect(segunda.statusCode, segunda.body).toBe(201);
    solicitudes.push(...(await db.solicitudPrivacidad.findMany({ where: { barberiaId: { in: barberias } } })).map(({ id }) => id));
    const rLista = await app.inject({ url: `${admin}?barberiaId=${a.id}`, headers: superadmin });
    expect(rLista.statusCode).toBe(200);
    const lista = rLista.json<{ solicitudes: { id: string }[] }>().solicitudes;
    expect(lista).toHaveLength(1);
    const id = lista[0]!.id;
    expect((await app.inject({ url: `${admin}/${id}`, headers: dueno })).statusCode).toBe(403);
    expect((await app.inject({ url: admin, headers: { "x-panel": "1" } })).statusCode).toBe(401);
    expect((await post("seguimiento", { codigo: "x".repeat(43) })).statusCode).toBe(404);
    const seguimiento = await post("seguimiento", { codigo, mensaje: "Información adicional sin documentos." });
    expect(seguimiento.json()).toEqual({ estado: "pendiente", mensajes: [] });
    expect(seguimiento.headers["cache-control"]).toBe("no-store");

    const gestion = (payload: object) => app.inject({ method: "PATCH", url: `${admin}/${id}`, headers: superadmin, payload });
    expect((await gestion({ version: 1, estado: "resuelta", respuesta: "Cierre inválido" })).statusCode).toBe(422);
    expect((await gestion({ version: 1, estado: "en_revision", observacion: "Observación interna" })).statusCode).toBe(204);
    expect((await gestion({ version: 2, estado: "verificada" })).statusCode).toBe(422);
    expect((await gestion({ version: 2, estado: "verificada", verificacion: {
      metodo: "canal_preexistente", nota: "Titularidad comprobada en canal previo.",
    } })).statusCode).toBe(204);
    expect((await gestion({ version: 2, observacion: "Edición desactualizada" })).statusCode).toBe(409);
    for (const barberiaId of barberias) await db.mensajeWhatsapp.create({ data: {
      barberiaId, telefono, direccion: "ENTRANTE", tipo: "texto", contenido: { texto: "Mensaje ficticio" },
    } });
    const revisar = (confirmar: string) => app.inject({
      method: "POST", url: `${admin}/${id}/revision`, headers: superadmin, payload: { version: 3, confirmar },
    });
    expect((await revisar("")).statusCode).toBe(400);
    const revision = await revisar("PREPARAR");
    expect(revision.statusCode, revision.body).toBe(200);
    expect(revision.json()).toMatchObject({ mensajesWhatsapp: 1 });
    expect(await db.mensajeWhatsapp.count({ where: { barberiaId: { in: barberias } } })).toBe(2);
    expect((await gestion({ version: 4, estado: "resuelta", respuesta: "Terminamos la revisión." })).statusCode).toBe(204);
    const cierre = await post("seguimiento", { codigo });
    expect(cierre.json()).toEqual({ estado: "resuelta", mensajes: [
      { autor: "equipo", texto: "Terminamos la revisión.", fecha: expect.any(String) },
    ] });
    const { codigo: codigoB } = segunda.json();
    expect((await post("seguimiento", { codigo: codigoB })).json()).toEqual({ estado: "pendiente", mensajes: [] });
    expect(cierre.body).not.toContain("Observación interna");
    expect(cierre.body).not.toContain(telefono);
    expect(await db.registroAuditoria.count({ where: { entidadId: id, entidad: "solicitud-privacidad" } })).toBe(4);
    expect((await db.solicitudPrivacidad.findUniqueOrThrow({ where: { id } })).codigoHash).not.toBe(codigo);
    const formulario = await app.inject({
      method: "POST", url: `${base}/seguimiento`, headers: { origin: web, "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({ codigo }).toString(),
    });
    expect(formulario.headers["content-type"]).toContain("text/html");
    expect(formulario.body).toContain("Terminamos la revisión.");
    expect((await post("solicitudes", { ...datos, slug: "no-existe" })).statusCode).toBe(422);
    expect((await post("solicitudes", { ...datos, slug: "no-existe" })).statusCode).toBe(422);
    expect((await post("solicitudes", datos)).statusCode).toBe(429);
  } finally {
    await app.close();
    await db.registroAuditoria.deleteMany({ where: { administradorId: { in: cuentas } } });
    await db.solicitudPrivacidad.deleteMany({ where: { OR: [{ id: { in: solicitudes } }, { barberiaId: { in: barberias } }] } });
    await db.administrador.deleteMany({ where: { id: { in: cuentas } } });
    await db.barberia.deleteMany({ where: { id: { in: barberias } } });
    await db.$disconnect();
  }
}, 25_000);
