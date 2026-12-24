import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import { ConversarWhatsapp } from "../../src/application/bot-whatsapp/casos/conversar-whatsapp.js";
import { AJUSTES_WHATSAPP } from "../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import type { LecturaConversacion } from "../../src/application/bot-whatsapp/puertos/interpretador-conversacion.js";
import type { BarberiaPublicaDto } from "../../src/application/barberias/dto/barberia-publica.dto.js";
import type { ReservaDto } from "../../src/application/reservas/dto/reserva.dto.js";
import { ConversacionesWhatsappPrisma } from "../../src/infrastructure/persistencia/bot-whatsapp/conversaciones-whatsapp-prisma.js";
import { ProteccionChatWhatsappPrisma } from "../../src/infrastructure/persistencia/bot-whatsapp/proteccion-chat-whatsapp-prisma.js";
import { crearBaseDatos, type BaseDatos } from "../../src/infrastructure/persistencia/prisma.js";

const prueba = process.env.BARBERHUB_TEST_DATABASE_URL;
const telefono = "+12025550109";
const inicial = new Date("2027-01-01T16:00:00Z");
const servicio = { id: "s", nombre: "Corte clásico", descripcion: null, precioCentavos: 4500, precioTexto: "Bs 45", duracionMin: 30, media: null };
const barberos = ["Alex", "Dani"].map((nombre) => ({
  id: nombre, nombre, especialidad: null, fotoUrl: null, fotoCuerpoUrl: null, servicioIds: [servicio.id], trabajos: [],
}));

function urlLocal() {
  const url = new URL(prueba!);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/barberhub_wa_test")) throw new Error("Se requiere PostgreSQL local desechable.");
  return url.href;
}

it.skipIf(!prueba)("recupera diálogo y borrador después de reiniciar, separa clientes y exige una propuesta enviada", async () => {
  let db = crearBaseDatos(urlLocal());
  const ids: string[] = [];
  let reloj = inicial;
  const crear = vi.fn().mockImplementation(async ({ inicio }: { inicio: Date }): Promise<ReservaDto> => ({
    id: "cita-ficticia", estado: "PENDIENTE", fecha: inicio.toISOString().slice(0, 10), hora: "15:00",
    inicio: inicio.toISOString(), fin: new Date(+inicio + 30 * 60_000).toISOString(), precioCentavos: 4500, precioTexto: "Bs 45",
    notas: null, servicio, barbero: { ...barberos[1]!, fotoUrl: null }, cliente: { nombre: null }, adelanto: null,
  }));
  const entradas = vi.fn();
  const lecturas: Record<string, Partial<LecturaConversacion>> = {
    "Qué servicios hay?": { intencion: "servicios", respuesta: "Solo ofrecemos {{dato}}." },
    "No tienen otros?": { intencion: "alternativas", respuesta: "Sí, ese es el único servicio." },
    "Cuál me recomiendas?": { intencion: "recomendar", respuesta: "¿Qué tipo de corte prefieres?" },
    "Prefiero uno clásico.": { intencion: "recomendar", servicio: 1, respuesta: "Te sugiero {{dato}}.", preferenciaEstilo: "clasico" },
    "Quiero ese.": { intencion: "reservar", servicio: 1, barbero: 1 },
    "Mañana por la tarde.": { intencion: "continuar", fecha: "2027-01-02", hora: "12:00", franja: "desde" },
    "Mejor el sábado.": { intencion: "continuar", fecha: "2027-01-09" },
    "Con otro barbero.": { intencion: "otro_barbero" },
    "hola": { intencion: "hola" },
  };
  function motor(conexion: BaseDatos, barberia: { id: string; slug: string }) {
    const catalogo: BarberiaPublicaDto = { ...barberia, nombre: "Ficticia", direccion: null, referencias: null, ubicacion: null, fotoEntradaUrl: null,
      whatsappNumero: null, zonaHoraria: "America/La_Paz", moneda: "BOB", tema: { id: "base", marca: {} }, pasosReserva: [], redes: [],
      estiloServicios: "desplegable", estiloBarberos: "clasico", servicios: [servicio], barberos };
    return new ConversarWhatsapp({
      reservaEnChat: true,
      reloj: { ahora: () => reloj }, conversaciones: new ConversacionesWhatsappPrisma(conexion), catalogo: { ejecutar: async () => catalogo },
      disponibilidad: { ejecutar: async ({ fecha }) => ({ fecha, zonaHoraria: catalogo.zonaHoraria,
        horarios: [{ hora: "15:00", inicio: `${fecha}T19:00:00Z`, fin: `${fecha}T19:30:00Z`, disponible: true }] }) },
      listar: async () => [], crear: { ejecutar: crear }, reservas: { obtener: async () => null, confirmar: async () => {}, cancelar: async () => {} },
      interpretador: { prioritario: true, async interpretar(e) {
        entradas(e);
        return { motor: "gemini", lectura: { intencion: "desconocida", servicio: null, barbero: null, fecha: null, hora: null, ...lecturas[e.mensaje] } };
      } },
    });
  }
  try {
    const a = await db.barberia.create({ data: { slug: `memoria-${randomUUID()}`, nombre: "A" } });
    ids.push(a.id);
    const b = await db.barberia.create({ data: { slug: `memoria-${randomUUID()}`, nombre: "B" } });
    ids.push(b.id);
    const clave = { barberiaId: a.id, interlocutor: telefono, canal: "meta:555" };
    let bot = motor(db, a);
    const mandar = async (mensaje: string, entregar = true, avanzar = 2000) => {
      reloj = new Date(+reloj + avanzar);
      const operacion = randomUUID();
      const resultado = await bot.ejecutar({ ...clave, slug: a.slug, telefono, nombre: null, texto: mensaje,
        ajustes: { ...AJUSTES_WHATSAPP, chatbot: true }, recibidoEn: new Date(Math.floor(+reloj / 1000) * 1000),
        cliente: { clave: { barberiaId: a.id, phoneNumberId: "555", destinatario: telefono }, operacion }, vigente: async () => true });
      if (entregar) await bot.registrarEnvio(clave, operacion, reloj, resultado, 10);
      return resultado;
    };
    expect((await mandar("Qué servicios hay?")).texto).toMatch(/Corte clásico/);
    expect((await mandar("No tienen otros?")).texto).toBe("Sí, ese es el único servicio.");
    expect((await mandar("Cuál me recomiendas?")).texto).toBe("¿Qué tipo de corte prefieres?");
    expect((await mandar("Prefiero uno clásico.")).texto).toContain("Corte clásico");
    expect((await mandar("Quiero ese.")).estado).toMatchObject({ servicioId: "s", barberoId: "Alex", paso: "fecha" });
    await mandar("Mañana por la tarde.");

    // Nuevo cliente Prisma y nueva instancia del caso, sin compartir memoria del proceso.
    await db.$disconnect();
    db = crearBaseDatos(urlLocal());
    bot = motor(db, a);
    const despues = await mandar("Mejor el sábado.", true, 40 * 60_000);
    expect(despues.estado).toMatchObject({ servicioId: "s", barberoId: "Alex", fecha: "2027-01-09", franja: "desde" });
    expect(entradas.mock.lastCall?.[0].preferenciaEstilo).toBe("clasico");
    expect(entradas.mock.lastCall?.[0].recuerdosNoConfiables).toEqual(expect.arrayContaining([
      expect.objectContaining({ cliente: "Mañana por la tarde.", asistente: expect.stringContaining("15:00") }),
    ]));
    expect((await mandar("Con otro barbero.")).estado).toMatchObject({ servicioId: "s", barberoId: "Dani", fecha: "2027-01-09" });
    await mandar("Sí, confirmame.");
    expect(crear).not.toHaveBeenCalled(); // no se eligió hora en el rango

    expect((await mandar("15:00", false)).estado.paso).toBe("confirmar");
    expect((await mandar("Sí, confirmame.")).texto).toContain("¿Confirmas la reserva?");
    expect(crear).not.toHaveBeenCalled(); // la primera propuesta no salió de WhatsApp
    await mandar("Sí, confirmame.", true, 0);
    expect(crear).not.toHaveBeenCalled(); // empate de timestamp con el envío
    await mandar("Sí, confirmame.");
    expect(crear).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ barberoId: "Dani", servicioId: "s", inicio: new Date("2027-01-09T19:00:00Z") }));
    await mandar("token: secreto-ficticio-no-retener");

    for (const [otro, interlocutor, canal] of [[a, "+12025550118", clave.canal], [b, telefono, clave.canal], [a, telefono, "meta:556"]] as const) {
      await motor(db, otro).ejecutar({ barberiaId: otro.id, slug: otro.slug, interlocutor, telefono: interlocutor, canal, nombre: null,
        texto: "hola", ajustes: { ...AJUSTES_WHATSAPP, chatbot: true } });
      expect(entradas.mock.lastCall?.[0].recuerdosNoConfiables).toBeUndefined();
    }
    const fila = await db.conversacionWhatsapp.findUniqueOrThrow({ where: { barberiaId_canal_interlocutor: clave } });
    expect(fila.turnos).toHaveLength(10);
    const orden = (fila.turnos as { en: string }[]).map(({ en }) => en);
    expect(orden).toEqual([...orden].sort());
    expect(JSON.stringify(fila)).not.toContain("secreto-ficticio-no-retener");
    expect(fila.estado).not.toHaveProperty("turnos");
    expect(fila.expiraEn).toEqual(new Date(+reloj + 24 * 3_600_000));
    await new ConversacionesWhatsappPrisma(db).depurar(new Date(+reloj + 24 * 3_600_000 + 1));
    expect(await db.conversacionWhatsapp.count({ where: clave })).toBe(0);
    // Un saludo empieza una conversación nueva, con la bienvenida, aunque haya una conversación reciente.
    await mandar("Quiero un corte.");
    expect((await mandar("hola")).texto).toMatch(/bienvenida/i);
  } finally {
    await db.barberia.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
}, 20_000);

it.skipIf(!prueba)("descarta eventos viejos e impide turnos simultáneos y escrituras de concesiones vencidas", async () => {
  const db = crearBaseDatos(urlLocal());
  const otro = crearBaseDatos(urlLocal());
  const b = await db.barberia.create({ data: { slug: `orden-${randomUUID()}`, nombre: "Ficticia" } });
  try {
    const clave = { barberiaId: b.id, phoneNumberId: "888", destinatario: telefono };
    const ahora = new Date();
    const guardas = [new ProteccionChatWhatsappPrisma(db), new ProteccionChatWhatsappPrisma(otro)];
    const tomados = await Promise.all(guardas.map((g) => g.admitir(clave, 12, ahora, ahora)));
    expect(tomados).toContainEqual({ motivo: "concurrencia", avisar: false });
    const activo = tomados.find((r) => "operacion" in r)!;
    await guardas[0]!.liberar(clave, activo.operacion);
    expect(await guardas[1]!.admitir(clave, 12, ahora, new Date(+ahora - 1000))).toEqual({ motivo: "evento-atrasado", avisar: false });
    expect(await guardas[1]!.admitir({ ...clave, destinatario: "+12025550119" }, 12, ahora, new Date(+ahora - 61_000)))
      .toEqual({ motivo: "evento-atrasado", avisar: false });
    const c = { barberiaId: b.id, interlocutor: telefono, canal: "meta:888" };
    const repoA = new ConversacionesWhatsappPrisma(db);
    const repoB = new ConversacionesWhatsappPrisma(otro);
    let entro!: () => void;
    let liberar!: () => void;
    const dentro = new Promise<void>((resolve) => { entro = resolve; });
    const continuar = new Promise<void>((resolve) => { liberar = resolve; });
    const tardia = repoA.procesar(c, ahora, async () => {
      entro();
      await continuar;
      return { estado: { paso: "fecha" }, texto: "Obsoleta" };
    });
    await dentro;
    try {
      expect(await repoB.procesar(c, ahora, async () => ({ estado: { paso: "menu" }, texto: "" }))).toMatchObject({ silenciar: true });
      await otro.conversacionWhatsapp.updateMany({ where: c, data: { bloqueoHasta: new Date(0) } });
      expect(await repoB.procesar(c, ahora, async () => ({ estado: { paso: "servicio" }, texto: "Actual" }))).toMatchObject({ texto: "Actual" });
    } finally { liberar(); }
    expect(await tardia).toMatchObject({ silenciar: true });
    expect((await db.conversacionWhatsapp.findFirstOrThrow({ where: c })).estado).toMatchObject({ paso: "servicio" });
  } finally {
    await db.barberia.delete({ where: { id: b.id } });
    await otro.$disconnect();
    await db.$disconnect();
  }
}, 20_000);
