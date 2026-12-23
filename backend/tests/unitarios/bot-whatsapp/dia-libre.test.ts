import { describe, expect, it, vi } from "vitest";
import { AtenderMensajeEntrante } from "../../../src/application/bot-whatsapp/casos/atender-mensaje-entrante.js";
import type { MensajeEntrante } from "../../../src/application/bot-whatsapp/mensajes/mensaje-entrante.js";
import type { MensajeSaliente } from "../../../src/application/bot-whatsapp/mensajes/mensaje-saliente.js";
import { AJUSTES_WHATSAPP } from "../../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import type { BarberiaMensajeria } from "../../../src/application/bot-whatsapp/puertos/directorio-barberias.js";
import type { CitaEquipo } from "../../../src/application/bot-whatsapp/puertos/agenda-equipo.js";
import { fechaLocal, sumarDias, diaSemana } from "../../../src/domain/compartido/zona-horaria.js";
import { idBotonCitasEquipo, idBotonDiaLibre, idBotonPedirLibre, leerBotonDiaLibre, leerDiaLibre, leerPedidoEquipo } from "../../../src/domain/guion-bot/bloqueo-chat.js";
import { normalizarFrase } from "../../../src/domain/guion-bot/guion.js";

const HOY = "2026-12-22"; // martes
const leer = (t: string) => leerDiaLibre(normalizarFrase(t), HOY, diaSemana(HOY));

describe("el barbero avisa que no trabaja un día", () => {
  it("entiende hoy, mañana y días de la semana", () => {
    expect(leer("Hoy no trabajaré")).toBe("2026-12-22");
    expect(leer("hoy no vengo")).toBe("2026-12-22");
    expect(leer("no voy a trabajar")).toBe("2026-12-22");
    expect(leer("estoy enfermo hoy")).toBe("2026-12-22");
    expect(leer("cierra mi agenda hoy")).toBe("2026-12-22");
    expect(leer("Mañana no trabajo")).toBe("2026-12-23");
    expect(leer("pasado mañana no vengo")).toBe("2026-12-24");
    expect(leer("el sábado no vengo")).toBe("2026-12-26");
    expect(leer("el martes no trabajo")).toBe("2026-12-22");
    expect(leer("el lunes me tomo el día")).toBe("2026-12-28");
    // Frases reales del barbero en producción.
    expect(leer("Mañana no iré al trabajo.")).toBe("2026-12-23");
    expect(leer("mañana no voy a ir")).toBe("2026-12-23");
    expect(leer("el viernes falto")).toBe("2026-12-25");
    expect(leer("cierra mi agenda mañana")).toBe("2026-12-23");
  });

  it("entiende lo que pide el equipo: citas de un día o su nombre en la web", () => {
    const pedido = (t: string) => leerPedidoEquipo(normalizarFrase(t), HOY, diaSemana(HOY));
    expect(pedido("mis citas de hoy")).toEqual({ tipo: "citas", fecha: "2026-12-22" });
    expect(pedido("qué tengo mañana")).toEqual({ tipo: "citas", fecha: "2026-12-23" });
    expect(pedido("tengo citas el sábado?")).toEqual({ tipo: "citas", fecha: "2026-12-26" });
    expect(pedido("Cómo que nombre éstoy en la web")).toEqual({ tipo: "nombre" });
    expect(pedido("cómo aparezco en la web")).toEqual({ tipo: "nombre" });
    expect(pedido("Hola")).toEqual({ tipo: "menu" });
  });

  it("no confunde un bloqueo de horas ni otras frases", () => {
    expect(leer("bloquea mi tarde")).toBeNull();
    expect(leer("no voy a estar en la mañana")).toBeNull();
    expect(leer("cierra mi agenda en la tarde")).toBeNull();
    expect(leer("bloquea de 14 a 17")).toBeNull();
    expect(leer("hola")).toBeNull();
    expect(leer("mañana a qué hora tengo cita")).toBeNull();
  });

  it("el botón lleva la fecha", () => {
    expect(leerBotonDiaLibre(idBotonDiaLibre("2026-12-26"))).toBe("2026-12-26");
    expect(leerBotonDiaLibre("eq-libre:mañana")).toBeNull();
    expect(leerBotonDiaLibre(null)).toBeNull();
  });
});

const EQUIPO = [
  { id: "00000000-0000-4000-8000-000000000001", nombre: "Diego Rojas", telefono: "+59170000001", servicioIds: ["s1"] },
  { id: "00000000-0000-4000-8000-000000000003", nombre: "Ale Vargas", telefono: null, servicioIds: ["s1"] },
];

describe("día libre por WhatsApp", () => {
  const BARBERO = "+59170000001";
  const DUENO = "+59170000002";
  const barberia: BarberiaMensajeria = {
    id: "b1", slug: "demo", nombre: "Barbería Demo", direccion: null, zonaHoraria: "America/La_Paz",
    phoneNumberId: "100000000000001", temaId: "base", colorPrimario: "#1a1a1a", fotoEntrada: null,
    ajustesWhatsapp: { ...AJUSTES_WHATSAPP, chatbot: true, presentacion: { interactivos: true, imagenes: "todas" } },
  };

  function preparar(citas: CitaEquipo[] = [], agenda: { inicio: Date; servicio: string; barbero: string; cliente?: string | null }[] = [],
    extra: Record<string, unknown> = {}) {
    const enviados: { para: string; m: MensajeSaliente }[] = [];
    const bloquear = vi.fn(async () => {});
    const diaLibre = vi.fn(async () => true);
    const atender = new AtenderMensajeEntrante({
      directorio: { porPhoneNumberId: async () => barberia, porId: async () => barberia, contactosEquipo: async () => [],
        telefonoDueno: async () => DUENO, esDelEquipo: async (_b: string, t: string) => t === BARBERO },
      registro: { registrarEntrante: async () => true, registrarSaliente: async () => {}, ultimoEntrante: async () => null },
      reservas: { obtener: async () => null, confirmar: async () => {}, cancelar: async () => {} },
      firmador: { firmarInvitacion: async () => "token" } as never,
      enviador: { enviar: async (_b: unknown, para: string, m: MensajeSaliente) => { enviados.push({ para, m }); return true; } } as never,
      config: { urlFrontend: "https://reservas.example.invalid" },
      agendaEquipo: vi.fn(async () => agenda),
      ...extra,
      guion: {
        avisos: { diaLibre } as never,
        datos: { publicado: async () => ({}), contexto: async () => ({ ficha: {} }) } as never,
        agenda: {
          consultas: { barberoPorTelefono: async (_b: string, t: string) => t === BARBERO ? { id: "m1", nombre: "Diego Rojas", telefono: BARBERO } : null,
            barberosActivos: async () => EQUIPO,
            citas: async () => citas } as never,
          acciones: { bloquear } as never,
          equipo: {} as never,
        },
      },
    });
    const mandar = (m: Partial<MensajeEntrante>) => atender.ejecutar({
      phoneNumberId: barberia.phoneNumberId, telefono: BARBERO, nombrePerfil: null, waMessageId: `wamid.${Math.random()}`,
      tipo: "texto", texto: "", botonId: null, recibidoEn: new Date(), ...m,
    } as MensajeEntrante);
    return { enviados, bloquear, diaLibre, mandar, atender };
  }
  const manana = () => sumarDias(fechaLocal(new Date(), "America/La_Paz"), 1);

  it("sin citas: pide confirmar, cierra el día y avisa al dueño", async () => {
    const c = preparar();
    expect(await c.mandar({ texto: "Mañana no trabajo" })).toBe("accion-equipo");
    const pregunta = c.enviados[0]!.m as Extract<MensajeSaliente, { tipo: "botones" }>;
    expect(pregunta.cuerpo).toContain("¿Cierro tu agenda de *mañana");
    expect(pregunta.botones[0]!.id).toBe(idBotonDiaLibre(manana()));
    expect(c.bloquear).not.toHaveBeenCalled();

    await c.mandar({ tipo: "boton", texto: "Sí, cerrar", botonId: pregunta.botones[0]!.id });
    expect(c.bloquear).toHaveBeenCalledOnce();
    const [, barbero, inicio, fin] = c.bloquear.mock.calls[0]! as unknown as [string, string, Date, Date];
    expect(barbero).toBe("m1");
    expect(+fin - +inicio).toBe(24 * 3_600_000);
    expect(c.diaLibre).toHaveBeenCalledWith(barberia, expect.objectContaining({ nombre: "Diego Rojas" }), expect.stringContaining("mañana"), []);
    expect(c.enviados.at(-1)!.m).toMatchObject({ texto: expect.stringContaining("Cerré tu agenda") });
  });

  it("«No» no cierra nada", async () => {
    const c = preparar();
    await c.mandar({ tipo: "boton", texto: "No", botonId: "eq-libre-no" });
    expect(c.bloquear).not.toHaveBeenCalled();
    expect(c.diaLibre).not.toHaveBeenCalled();
  });

  it("con citas: no cierra la agenda y avisa al dueño con las citas", async () => {
    const inicio = new Date(Date.now() + 26 * 3_600_000);
    const c = preparar([{ id: "r1", inicio, fin: new Date(+inicio + 1_800_000), cliente: "Juan Pérez", telefono: "+59170000009", servicio: "Corte", servicioId: "s1" }]);
    await c.mandar({ texto: "hoy no vengo" });
    // Aunque el barbero toque un botón viejo de confirmar, con citas no se cierra.
    await c.mandar({ tipo: "boton", texto: "Sí, cerrar", botonId: idBotonDiaLibre(manana()) });
    expect(c.bloquear).not.toHaveBeenCalled();
    expect(c.enviados.at(-1)!.m).toMatchObject({ texto: expect.stringMatching(/Tienes 1 cita .*Juan\)\. No cerré tu agenda: ya le avisé al admin/) });
    expect(c.diaLibre).toHaveBeenLastCalledWith(barberia, expect.anything(), expect.any(String), [expect.stringContaining("Juan")]);
  });

  it("con citas y reubicación: ofrece avisar a los clientes, pide el motivo y propone otro barbero", async () => {
    const inicio = new Date(Date.now() + 26 * 3_600_000);
    const proponer = vi.fn(async () => ({ texto: "Listo. Avisé a tus clientes", enviadas: 1, porLlamar: 0 }));
    const c = preparar([{ id: "r1", inicio, fin: new Date(+inicio + 1_800_000), cliente: "Juan Pérez", telefono: "+59170000009", servicio: "Corte", servicioId: "s1" }],
      [], { reubicar: { proponer, responder: vi.fn() } });
    await c.mandar({ texto: "Mañana no trabajo" });
    const pregunta = c.enviados.at(-1)!.m as Extract<MensajeSaliente, { tipo: "botones" }>;
    expect(pregunta.cuerpo).toMatch(/^Tienes 1 cita mañana \(/);
    expect(pregunta.cuerpo).not.toContain("el mañana");
    expect(pregunta.botones.map((b) => b.titulo)).toEqual(["Avisar y proponer", "Que lo vea el admin", "No, sí voy"]);
    expect(c.diaLibre).not.toHaveBeenCalled();

    await c.mandar({ tipo: "boton", texto: "Avisar y proponer", botonId: pregunta.botones[0]!.id });
    const motivos = c.enviados.at(-1)!.m as Extract<MensajeSaliente, { tipo: "botones" }>;
    expect(motivos.botones.map((b) => b.titulo)).toEqual(["Motivos personales", "Salud", "Sin motivo"]);
    expect(proponer).not.toHaveBeenCalled();

    await c.mandar({ tipo: "boton", texto: "Salud", botonId: motivos.botones[1]!.id });
    expect(proponer).toHaveBeenCalledWith(barberia, expect.objectContaining({ id: "m1" }), manana(), "salud");
    expect(c.enviados.at(-1)!.m).toMatchObject({ texto: "Listo. Avisé a tus clientes" });
  });

  it("con traspaso: «Pasar a otro barbero» muestra la lista, pide el motivo y le pregunta al elegido", async () => {
    const inicio = new Date(Date.now() + 26 * 3_600_000);
    const elegir = vi.fn(async () => ({ tipo: "lista", cuerpo: "¿A qué barbero…?", textoBoton: "Elegir barbero", secciones: [] }) as MensajeSaliente);
    const solicitar = vi.fn(async () => ({ tipo: "texto", texto: "Le pregunté a *Ale*" }) as MensajeSaliente);
    const pendiente = vi.fn(async () => null);
    const c = preparar([{ id: "r1", inicio, fin: new Date(+inicio + 1_800_000), cliente: "Juan Pérez", telefono: "+59170000009", servicio: "Corte", servicioId: "s1" }],
      [], { reubicar: { proponer: vi.fn(), responder: vi.fn() }, traspasar: { elegir, solicitar, responder: vi.fn(), pendiente } });
    await c.mandar({ texto: "Mañana no trabajo" });
    const opciones = c.enviados.at(-1)!.m as Extract<MensajeSaliente, { tipo: "botones" }>;
    expect(opciones.botones.map((b) => b.titulo)).toEqual(["Pasar a otro barbero", "Que lo vea el admin", "No, sí voy"]);
    await c.mandar({ tipo: "boton", texto: "Pasar a otro barbero", botonId: opciones.botones[0]!.id });
    expect(elegir).toHaveBeenCalledWith(barberia, expect.objectContaining({ id: "m1" }), manana());
    await c.mandar({ tipo: "boton", texto: "Ale Vargas", botonId: `eq-pasar:${manana()}:${EQUIPO[1]!.id}` });
    const motivos = c.enviados.at(-1)!.m as Extract<MensajeSaliente, { tipo: "botones" }>;
    expect(motivos.botones.map((b) => b.titulo)).toEqual(["Motivos personales", "Salud", "Sin motivo"]);
    await c.mandar({ tipo: "boton", texto: "Sin motivo", botonId: motivos.botones[2]!.id });
    expect(solicitar).toHaveBeenCalledWith(barberia, expect.objectContaining({ id: "m1" }), EQUIPO[1]!.id, manana(), "ninguno");
    expect(c.enviados.at(-1)!.m).toMatchObject({ texto: "Le pregunté a *Ale*" });
  });

  it("el barbero elegido responde con los botones del pedido", async () => {
    const responder = vi.fn(async () => ({ tipo: "texto", texto: "¡Gracias, Diego!" }) as MensajeSaliente);
    const c = preparar([], [], { traspasar: { elegir: vi.fn(), solicitar: vi.fn(), responder, pendiente: vi.fn(async () => null) } });
    await c.mandar({ tipo: "boton", texto: "Sí, las tomo", botonId: "tr:si:00000000-0000-4000-8000-0000000000a1" });
    expect(responder).toHaveBeenCalledWith(barberia, expect.objectContaining({ id: "m1" }), "00000000-0000-4000-8000-0000000000a1", true);
    expect(c.enviados.at(-1)!.m).toMatchObject({ texto: "¡Gracias, Diego!" });
  });

  it("«Que lo vea el admin» solo avisa al dueño, como antes", async () => {
    const inicio = new Date(Date.now() + 26 * 3_600_000);
    const proponer = vi.fn();
    const c = preparar([{ id: "r1", inicio, fin: new Date(+inicio + 1_800_000), cliente: "Juan Pérez", telefono: "+59170000009", servicio: "Corte", servicioId: "s1" }],
      [], { reubicar: { proponer, responder: vi.fn() } });
    await c.mandar({ tipo: "boton", texto: "Que lo vea el admin", botonId: `eq-admin:${manana()}` });
    expect(c.diaLibre).toHaveBeenCalledOnce();
    expect(proponer).not.toHaveBeenCalled();
    expect(c.bloquear).not.toHaveBeenCalled();
  });

  it("un cliente que escribe «hoy no vengo» no pasa por aquí", async () => {
    const c = preparar();
    await c.mandar({ telefono: "+59170000055", texto: "hoy no vengo" }).catch(() => null);
    expect(c.bloquear).not.toHaveBeenCalled();
    expect(c.diaLibre).not.toHaveBeenCalled();
  });
});

describe("asistente del equipo", () => {
  const BARBERO = "+59170000001";
  const DUENO = "+59170000002";
  const barberia = {
    id: "b1", slug: "demo", nombre: "Barbería Demo", direccion: null, zonaHoraria: "America/La_Paz",
    phoneNumberId: "100000000000001", temaId: "base", colorPrimario: "#1a1a1a", fotoEntrada: null,
    ajustesWhatsapp: { ...AJUSTES_WHATSAPP, chatbot: true, presentacion: { interactivos: true, imagenes: "todas" } },
  } as BarberiaMensajeria;
  function preparar(extra: Record<string, unknown> = {}) {
    const enviados: { para: string; m: MensajeSaliente }[] = [];
    const agendaEquipo = vi.fn(async (_b: unknown, telefono: string, _f?: string, deBarbero?: string | null) => telefono === DUENO && deBarbero
      ? [{ inicio: new Date("2026-12-23T15:00:00Z"), servicio: "Barba", barbero: "Ale Vargas", cliente: null }]
      : telefono === BARBERO
      ? [{ inicio: new Date("2026-12-23T14:00:00Z"), servicio: "Corte", barbero: "Diego Rojas", cliente: "Juan Pérez" }]
      : [{ inicio: new Date("2026-12-23T14:00:00Z"), servicio: "Corte", barbero: "Diego Rojas", cliente: "Juan Pérez" },
        { inicio: new Date("2026-12-23T15:00:00Z"), servicio: "Barba", barbero: "Ale Vargas", cliente: null }]);
    const atender = new AtenderMensajeEntrante({
      directorio: { porPhoneNumberId: async () => barberia, porId: async () => barberia, contactosEquipo: async () => [],
        telefonoDueno: async () => DUENO, esDelEquipo: async (_b: string, t: string) => t === BARBERO || t === DUENO },
      registro: { registrarEntrante: async () => true, registrarSaliente: async () => {}, ultimoEntrante: async () => null },
      reservas: { obtener: async () => null, confirmar: async () => {}, cancelar: async () => {} },
      firmador: { firmarInvitacion: async () => "token" } as never,
      enviador: { enviar: async (_b: unknown, para: string, m: MensajeSaliente) => { enviados.push({ para, m }); return true; } } as never,
      config: { urlFrontend: "https://reservas.example.invalid" },
      agendaEquipo,
      ...extra,
      guion: {
        avisos: { diaLibre: vi.fn(async () => true) } as never,
        datos: { publicado: async () => ({}), contexto: async () => ({ ficha: {} }) } as never,
        agenda: {
          consultas: { barberoPorTelefono: async (_b: string, t: string) => t === BARBERO ? { id: "m1", nombre: "Diego Rojas", telefono: BARBERO } : null,
            barberosActivos: async () => EQUIPO,
            citas: async () => [] } as never,
          acciones: { bloquear: vi.fn() } as never,
          equipo: {} as never,
        },
      },
    });
    const mandar = (telefono: string, m: Partial<MensajeEntrante>) => atender.ejecutar({
      phoneNumberId: barberia.phoneNumberId, telefono, nombrePerfil: null, waMessageId: `wamid.${Math.random()}`,
      tipo: "texto", texto: "", botonId: null, recibidoEn: new Date(), ...m,
    } as MensajeEntrante);
    const ultimo = () => enviados.at(-1)!.m as { cuerpo?: string; texto?: string; botones?: { id: string }[] };
    return { mandar, ultimo, agendaEquipo };
  }

  it("al barbero: su menú habla solo de sus citas y ofrece avisar el día libre", async () => {
    const c = preparar();
    await c.mandar(BARBERO, { texto: "Hola" });
    expect(c.ultimo().cuerpo).toContain("Hola, Diego");
    expect(c.ultimo().cuerpo).toContain("tus citas o tus horas libres");
    expect(c.ultimo().botones!.map((b) => b.id)).toEqual([idBotonCitasEquipo("hoy"), idBotonCitasEquipo("manana"), idBotonPedirLibre]);
  });

  it("al barbero: sus citas de mañana, sin las de otros barberos", async () => {
    const c = preparar();
    await c.mandar(BARBERO, { tipo: "boton", texto: "Mis citas de mañana", botonId: idBotonCitasEquipo("manana") });
    expect(c.agendaEquipo).toHaveBeenLastCalledWith(expect.anything(), BARBERO, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), undefined);
    expect(c.ultimo().texto).toMatch(/^Mañana tienes 1 cita:\n• 10:00 · Corte · Juan$/);
  });

  it("al barbero: le dice cómo aparece en la web", async () => {
    const c = preparar();
    await c.mandar(BARBERO, { texto: "Cómo que nombre éstoy en la web" });
    expect(c.ultimo().texto).toContain("apareces como *Diego Rojas*");
  });

  it("«Mañana no trabajo» desde el menú pide confirmar (no cierra directo)", async () => {
    const c = preparar();
    await c.mandar(BARBERO, { tipo: "boton", texto: "Mañana no trabajo", botonId: idBotonPedirLibre });
    expect(c.ultimo().cuerpo).toContain("¿Cierro tu agenda de *mañana");
  });

  it("al admin: su propio menú y las citas de toda la barbería", async () => {
    const c = preparar();
    await c.mandar(DUENO, { texto: "hola" });
    expect(c.ultimo().cuerpo).toContain("las citas de todos, las de un barbero o los horarios libres");
    await c.mandar(DUENO, { texto: "citas de mañana" });
    expect(c.ultimo().texto).toContain("Mañana la barbería tiene 2 citas");
    expect(c.ultimo().texto).toContain("· Ale Vargas");
  });

  it("al admin: las citas de un barbero por su nombre, con botones para seguir", async () => {
    const c = preparar({ horasLibres: vi.fn(async () => ["16:00", "16:30"]) });
    await c.mandar(DUENO, { texto: "cuántas citas tiene Ale mañana" });
    expect(c.agendaEquipo).toHaveBeenLastCalledWith(expect.anything(), DUENO, expect.any(String), EQUIPO[1]!.id);
    expect(c.ultimo().cuerpo).toMatch(/^Mañana \*Ale Vargas\* tiene 1 cita:\n• 11:00 · Barba$/);
    expect(c.ultimo().botones!.map((b) => (b as { titulo?: string }).titulo)).toEqual(["Libres de Ale", "Citas de todos", "Citas de hoy"]);
  });

  it("horas libres: el barbero las suyas, el admin las de todos", async () => {
    const horasLibres = vi.fn(async (_b: unknown, barberoId: string) => barberoId === "m1" || barberoId === EQUIPO[0]!.id ? ["10:00", "10:30"] : []);
    const c = preparar({ horasLibres });
    await c.mandar(BARBERO, { texto: "qué horas libres tengo mañana" });
    expect(horasLibres).toHaveBeenLastCalledWith(expect.anything(), "m1", expect.any(String));
    expect(c.ultimo().cuerpo).toBe("Tus horas libres mañana: 10:00, 10:30.");
    await c.mandar(DUENO, { texto: "horarios disponibles de hoy" });
    expect(c.ultimo().cuerpo).toBe("Horas libres hoy:\n• *Diego Rojas*: 10:00, 10:30\n• *Ale Vargas*: sin horas libres");
  });

  it("al barbero que pregunta por otro solo le muestra lo suyo", async () => {
    const c = preparar({ horasLibres: vi.fn(async () => []) });
    await c.mandar(BARBERO, { texto: "citas de Ale mañana" });
    expect(c.agendaEquipo).toHaveBeenLastCalledWith(expect.anything(), BARBERO, expect.any(String), undefined);
    expect(c.ultimo().cuerpo).toMatch(/^Solo puedo mostrarte \*tus\* citas y horarios\.\n\nMañana tienes 1 cita/);
  });

  it("lo que no entiende lo dice y muestra el menú", async () => {
    const c = preparar();
    await c.mandar(BARBERO, { texto: "pásame el wifi" });
    expect(c.ultimo().cuerpo).toMatch(/^No entendí bien el pedido\. Puedo mostrarte tus citas/);
  });

  it("si la barbería usa solo texto, un barbero puede consultar sus citas y responder sin menú", async () => {
    const soloTexto = { ...barberia, ajustesWhatsapp: {
      ...AJUSTES_WHATSAPP, chatbot: true, presentacion: { ...AJUSTES_WHATSAPP.presentacion, interactivos: false },
    } };
    const c = preparar({
      directorio: { porPhoneNumberId: async () => soloTexto, porId: async () => soloTexto, contactosEquipo: async () => [],
        telefonoDueno: async () => DUENO, esDelEquipo: async () => true },
      horasLibres: vi.fn(async () => []),
    });
    await c.mandar(BARBERO, { texto: "Mis citas de mañana" });
    expect(c.ultimo()).toMatchObject({ tipo: "texto", texto: expect.stringContaining("Mañana tienes 1 cita") });
    await c.mandar(BARBERO, { texto: "Muchas gracias" });
    expect(c.ultimo()).toMatchObject({ tipo: "texto", texto: "¡Con gusto! Si necesitas algo más de la agenda, dime." });
  });
});
