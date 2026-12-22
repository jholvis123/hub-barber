import { describe, expect, it } from "vitest";
import { aprenderPregunta, esConsultable, idBotonConsulta, leerBotonConsulta, preguntaLimpia } from "../../../src/domain/guion-bot/consulta-equipo.js";
import { leerFicha, type FichaBot } from "../../../src/domain/guion-bot/ficha-bot.js";
import { CONTENIDO_VACIO } from "../../../src/domain/guion-bot/guion.js";
import { ConsultasEquipo, TAREA_DEMORA_CONSULTA } from "../../../src/application/bot-whatsapp/casos/consultas-equipo.js";
import { ConversarWhatsapp } from "../../../src/application/bot-whatsapp/casos/conversar-whatsapp.js";
import { ResponderGuion } from "../../../src/application/bot-whatsapp/casos/responder-guion.js";
import { AJUSTES_WHATSAPP } from "../../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import type { ConsultaEquipo, RepositorioConsultas } from "../../../src/application/bot-whatsapp/puertos/consultas-equipo.js";
import type { ConversacionesWhatsapp, EstadoConversacion } from "../../../src/application/bot-whatsapp/puertos/conversaciones-whatsapp.js";
import type { InterpretadorConversacion, LecturaConversacion } from "../../../src/application/bot-whatsapp/puertos/interpretador-conversacion.js";
import type { BarberiaMensajeria } from "../../../src/application/bot-whatsapp/puertos/directorio-barberias.js";
import type { MensajeEntrante } from "../../../src/application/bot-whatsapp/mensajes/mensaje-entrante.js";
import type { MensajeSaliente } from "../../../src/application/bot-whatsapp/mensajes/mensaje-saliente.js";
import type { BarberiaPublicaDto } from "../../../src/application/barberias/dto/barberia-publica.dto.js";

const UUID = "0b9f0c4e-5d1a-4c3b-9a7e-2f6d8c1b3a50";

describe("consulta al dueño: reglas", () => {
  it("quita los saludos de la pregunta", () => {
    expect(preguntaLimpia("Hola, buenas tardes! ¿hacen cejas con hilo?")).toBe("hacen cejas con hilo");
    expect(preguntaLimpia("hola")).toBe("hola");
  });

  it("solo consulta lo que tiene contenido", () => {
    expect(esConsultable("hacen cejas con hilo?")).toBe(true);
    expect(esConsultable("jajaja")).toBe(false);
    expect(esConsultable("ok")).toBe(false);
    expect(esConsultable("hola!!")).toBe(false);
  });

  it("lee los botones del dueño y rechaza los ajenos", () => {
    expect(leerBotonConsulta(idBotonConsulta("si", UUID))).toEqual({ accion: "si", consultaId: UUID });
    expect(leerBotonConsulta(`cq:borrar:${UUID}`)).toBeNull();
    expect(leerBotonConsulta("cq:si:123")).toBeNull();
    expect(leerBotonConsulta("m:web")).toBeNull();
  });

  it("aprende la respuesta como pregunta propia, la actualiza y respeta el límite", () => {
    const ficha = leerFicha({});
    const r1 = aprenderPregunta(ficha, "hola, hacen cejas con hilo?", "Sí, Bs 15.");
    expect(r1).not.toBe("llena");
    if (r1 === "llena") return;
    expect(r1.resultado).toBe("nueva");
    expect(r1.ficha.preguntas).toEqual([{ pregunta: "hacen cejas con hilo", frases: [], respuesta: "Sí, Bs 15." }]);
    const r2 = aprenderPregunta(r1.ficha, "Hacen cejas con hilo", "Sí, Bs 20.");
    expect(r2 !== "llena" && r2.resultado).toBe("actualizada");
    const llena: FichaBot = { ...ficha, preguntas: Array.from({ length: 20 }, (_, i) => ({ pregunta: `pregunta ${i}`, frases: [], respuesta: "x" })) };
    expect(aprenderPregunta(llena, "otra cosa distinta", "y")).toBe("llena");
  });
});

function repoMemoria(): RepositorioConsultas & { filas: ConsultaEquipo[] } {
  const filas: ConsultaEquipo[] = [];
  return {
    filas,
    async crear(d, ahora) {
      const c: ConsultaEquipo = { ...d, id: filas.length ? UUID.replace(/0$/, String(filas.length)) : UUID, numero: filas.length + 12, waAviso: null,
        estado: "abierta", respuesta: null, demoraAvisadaEn: null, respondidaEn: null, creadaEn: ahora };
      filas.push(c);
      return c;
    },
    async anotarAviso(id, wa) { filas.find((f) => f.id === id)!.waAviso = wa; },
    async porId(_b, id) { return filas.find((f) => f.id === id) ?? null; },
    async porAviso(_b, wa) { return filas.find((f) => f.waAviso === wa) ?? null; },
    async abiertasDe(_b, cliente) { return filas.filter((f) => f.cliente === cliente && f.estado === "abierta").length; },
    async cerrar(id, estado, respuesta, ahora) {
      const f = filas.find((x) => x.id === id);
      if (!f || f.estado !== "abierta") return false;
      Object.assign(f, { estado, respuesta, respondidaEn: ahora });
      return true;
    },
    async marcarDemora(id, ahora) {
      const f = filas.find((x) => x.id === id);
      if (!f || f.estado !== "abierta" || f.demoraAvisadaEn) return false;
      f.demoraAvisadaEn = ahora;
      return true;
    },
    async borrar(id) { filas.splice(filas.findIndex((f) => f.id === id), 1); },
  };
}

const DUENO = "+59170000001";
const CLIENTE = "+59171234542";
const barberiaMsj = { id: "b1", slug: "filo", nombre: "Filo Barber Club", phoneNumberId: "123456", zonaHoraria: "America/La_Paz",
  ajustesWhatsapp: { ...AJUSTES_WHATSAPP, chatbot: true } } as unknown as BarberiaMensajeria;

function preparar(opciones: { dueno?: string | null; ultimoCliente?: Date | null; avisoFalla?: boolean } = {}) {
  const ahora = new Date("2027-01-05T19:00:00Z");
  const repo = repoMemoria();
  const enviados: { para: string; m: MensajeSaliente }[] = [];
  const avisos: { para: string; m: MensajeSaliente }[] = [];
  const tareas: { nombre: string; datos: object; ejecutarEn?: Date }[] = [];
  const personas: string[] = [];
  const bandeja: string[] = [];
  let ficha: unknown = {};
  const consultas = new ConsultasEquipo({
    repo, reloj: { ahora: () => ahora },
    directorio: { telefonoDueno: async () => opciones.dueno === undefined ? DUENO : opciones.dueno, porId: async () => barberiaMsj },
    registro: { ultimoEntrante: async () => opciones.ultimoCliente === undefined ? new Date(+ahora - 60_000) : opciones.ultimoCliente },
    enviador: { enviar: async (_b, para, m) => { enviados.push({ para, m }); return true; } },
    avisos: { consulta: async (_b, para, m) => { if (opciones.avisoFalla) return false; avisos.push({ para, m }); return "wamid.AVISO"; } },
    fichas: { leer: async () => ({ barberiaId: "b1", nombre: "", direccion: null, referencias: null, ubicacion: false, ficha }), guardar: async (_b, f) => { ficha = f; } },
    atencion: { pedirPersona: async (c) => { personas.push(c.destinatario); }, avisar: async (c) => { bandeja.push(c.destinatario); } },
    cola: { encolar: async (nombre, datos, o) => { tareas.push({ nombre, datos, ejecutarEn: o?.ejecutarEn }); } },
    enlaceReserva: async () => "https://web/filo?t=x",
  });
  const respuestas: MensajeSaliente[] = [];
  const responder = async (m: MensajeSaliente) => { respuestas.push(m); return true; };
  const delDueno = (extra: Partial<MensajeEntrante>): MensajeEntrante => ({ waMessageId: "w", phoneNumberId: "123456", telefono: DUENO,
    nombrePerfil: "Dueño", tipo: "texto", texto: null, botonId: null, recibidoEn: ahora, ...extra });
  return { consultas, repo, enviados, avisos, tareas, personas, bandeja, respuestas, responder, delDueno, ficha: () => ficha, ahora };
}

describe("consulta al dueño: el caso de uso", () => {
  it("abre la consulta, avisa al dueño con botones y programa la demora", async () => {
    const p = preparar();
    expect(await p.consultas.abrir(barberiaMsj, { telefono: CLIENTE, nombre: "Juan Pérez" }, "hacen cejas con hilo?")).toBe(true);
    expect(p.avisos).toHaveLength(1);
    expect(p.avisos[0]!.para).toBe(DUENO);
    const aviso = p.avisos[0]!.m;
    expect(aviso.tipo === "botones" && aviso.cuerpo).toContain("Consulta #12");
    expect(aviso.tipo === "botones" && aviso.cuerpo).toContain("«hacen cejas con hilo?»");
    expect(aviso.tipo === "botones" && aviso.botones.map((b) => b.titulo)).toEqual(["Sí, se puede", "No, por ahora", "Le escribo yo"]);
    expect(p.repo.filas[0]!.waAviso).toBe("wamid.AVISO");
    expect(p.tareas[0]).toMatchObject({ nombre: TAREA_DEMORA_CONSULTA, ejecutarEn: new Date(+p.ahora + 15 * 60_000) });
  });

  it("si el aviso al dueño no sale (fuera de 24 h y sin plantilla), la consulta queda en la bandeja del panel", async () => {
    const p = preparar({ avisoFalla: true });
    expect(await p.consultas.abrir(barberiaMsj, { telefono: CLIENTE, nombre: "Juan" }, "hacen depilacion con hilo")).toBe(true);
    expect(p.bandeja).toEqual([CLIENTE]);
    expect(p.repo.filas[0]).toMatchObject({ estado: "abierta", waAviso: null });
    expect(p.tareas[0]?.nombre).toBe(TAREA_DEMORA_CONSULTA);
  });

  it("sin dueño, o si pregunta el mismo dueño, no abre nada", async () => {
    expect(await preparar({ dueno: null }).consultas.abrir(barberiaMsj, { telefono: CLIENTE, nombre: null }, "algo raro aqui")).toBe(false);
    const p = preparar();
    expect(await p.consultas.abrir(barberiaMsj, { telefono: DUENO, nombre: null }, "algo raro aqui")).toBe(false);
    expect(p.repo.filas).toHaveLength(0);
  });

  it("no molesta al dueño con más de 3 consultas abiertas del mismo cliente", async () => {
    const p = preparar();
    for (let i = 0; i < 3; i++) await p.consultas.abrir(barberiaMsj, { telefono: CLIENTE, nombre: null }, `pregunta numero ${i}`);
    expect(await p.consultas.abrir(barberiaMsj, { telefono: CLIENTE, nombre: null }, "pregunta numero 4")).toBe(false);
    expect(p.avisos).toHaveLength(3);
  });

  it("el dueño responde citando: llega al cliente y se ofrece guardarla", async () => {
    const p = preparar();
    await p.consultas.abrir(barberiaMsj, { telefono: CLIENTE, nombre: "Juan" }, "hacen cejas con hilo?");
    const atendida = await p.consultas.delEquipo(barberiaMsj, p.delDueno({ texto: "Sí, Bs 15. Las hace Diego.", citaId: "wamid.AVISO" }), p.responder);
    expect(atendida).toBe(true);
    expect(p.enviados).toEqual([{ para: CLIENTE, m: { tipo: "enlace", textoBoton: "Reservar en la web", url: "https://web/filo?t=x",
      cuerpo: "Te respondo de parte del equipo de *Filo Barber Club*:\n\n«Sí, Bs 15. Las hace Diego.»" } }]);
    expect(p.respuestas[0]).toMatchObject({ tipo: "botones", cuerpo: expect.stringContaining("Listo, se lo envié a Juan") });
    expect(p.repo.filas[0]).toMatchObject({ estado: "respondida", respuesta: "Sí, Bs 15. Las hace Diego." });
    // Guardar: queda como pregunta propia de la ficha.
    await p.consultas.delEquipo(barberiaMsj, p.delDueno({ tipo: "boton", botonId: idBotonConsulta("guardar", p.repo.filas[0]!.id) }), p.responder);
    expect(leerFicha(p.ficha()).preguntas).toEqual([{ pregunta: "hacen cejas con hilo", frases: [], respuesta: "Sí, Bs 15. Las hace Diego." }]);
    // Una segunda respuesta ya no se envía.
    await p.consultas.delEquipo(barberiaMsj, p.delDueno({ texto: "otra cosa", citaId: "wamid.AVISO" }), p.responder);
    expect(p.enviados).toHaveLength(1);
    expect(p.respuestas.at(-1)).toEqual({ tipo: "texto", texto: "La consulta #12 ya fue respondida." });
  });

  it("botón rápido «No, por ahora» y «Solo esta vez» no guarda", async () => {
    const p = preparar();
    await p.consultas.abrir(barberiaMsj, { telefono: CLIENTE, nombre: null }, "pagan en dolares?");
    const id = p.repo.filas[0]!.id;
    await p.consultas.delEquipo(barberiaMsj, p.delDueno({ tipo: "boton", botonId: idBotonConsulta("no", id) }), p.responder);
    expect(p.enviados[0]!.m).toMatchObject({ cuerpo: expect.stringContaining("«Por ahora no, disculpa.»") });
    await p.consultas.delEquipo(barberiaMsj, p.delDueno({ tipo: "boton", botonId: idBotonConsulta("solo", id) }), p.responder);
    expect(p.respuestas.at(-1)).toEqual({ tipo: "texto", texto: "Listo, no la guardé." });
    expect(p.ficha()).toEqual({});
  });

  it("«Le escribo yo» pasa la conversación a una persona", async () => {
    const p = preparar();
    await p.consultas.abrir(barberiaMsj, { telefono: CLIENTE, nombre: "Juan" }, "puedo ir con mi perro?");
    await p.consultas.delEquipo(barberiaMsj, p.delDueno({ tipo: "boton", botonId: idBotonConsulta("yo", p.repo.filas[0]!.id) }), p.responder);
    expect(p.personas).toEqual([CLIENTE]);
    expect(p.repo.filas[0]!.estado).toBe("persona");
    expect(p.enviados[0]!.m).toEqual({ tipo: "texto", texto: "Alguien del equipo de *Filo Barber Club* te escribirá por aquí en un momento." });
  });

  it("otro número no puede responder la consulta, y citar otro mensaje sigue el flujo normal", async () => {
    const p = preparar();
    await p.consultas.abrir(barberiaMsj, { telefono: CLIENTE, nombre: null }, "algo que preguntar");
    expect(await p.consultas.delEquipo(barberiaMsj, p.delDueno({ telefono: "+59179999999", texto: "sí", citaId: "wamid.AVISO" }), p.responder)).toBe(true);
    expect(p.enviados).toHaveLength(0);
    expect(await p.consultas.delEquipo(barberiaMsj, p.delDueno({ texto: "hola", citaId: "wamid.OTRO" }), p.responder)).toBe(false);
  });

  it("fuera de las 24 horas del cliente no envía y lo explica", async () => {
    const p = preparar({ ultimoCliente: new Date("2027-01-01T00:00:00Z") });
    await p.consultas.abrir(barberiaMsj, { telefono: CLIENTE, nombre: "Juan" }, "algo que preguntar");
    await p.consultas.delEquipo(barberiaMsj, p.delDueno({ texto: "Sí", citaId: "wamid.AVISO" }), p.responder);
    expect(p.enviados).toHaveLength(0);
    expect(p.repo.filas[0]!.estado).toBe("abierta");
  });

  it("15 minutos sin respuesta: avisa una sola vez al cliente", async () => {
    const p = preparar();
    await p.consultas.abrir(barberiaMsj, { telefono: CLIENTE, nombre: null }, "algo que preguntar");
    const datos = { barberiaId: "b1", consultaId: p.repo.filas[0]!.id };
    expect(await p.consultas.avisarDemora(datos)).toBe(true);
    expect(await p.consultas.avisarDemora(datos)).toBe(false);
    expect(p.enviados[0]!.m).toMatchObject({ tipo: "botones", cuerpo: expect.stringContaining("El equipo está ocupado") });
  });
});

// ── La IA elige un tema del guion y el bot pasa la pregunta al dueño ──

const s = (id: string, nombre: string, bs: number) => ({ id, nombre, descripcion: null, precioCentavos: bs * 100, precioTexto: `Bs ${bs}`, duracionMin: 30, media: null });
const catalogo = {
  id: "b1", slug: "filo", nombre: "Filo Barber Club", direccion: "Av. Heroínas 123", referencias: "Frente a la Plaza Colón.", ubicacion: { lat: -17.39, lng: -66.15 },
  fotoEntradaUrl: null, whatsappNumero: null, zonaHoraria: "America/La_Paz", moneda: "BOB", tema: { id: "base", marca: {} }, pasosReserva: [],
  estiloServicios: "desplegable", estiloBarberos: "clasico", servicios: [s("s1", "Corte Clásico", 50), s("s2", "Degradado", 45)],
  barberos: [{ id: "m1", nombre: "Andrea", especialidad: null, fotoUrl: null, fotoCuerpoUrl: null, servicioIds: ["s1", "s2"] }],
} as unknown as BarberiaPublicaDto;
const fichaBase = leerFicha({ preguntas: [{ pregunta: "hacen cejas con hilo", respuesta: "Sí, Bs 15.", frases: [] }] });

function bot(lectura?: Partial<LecturaConversacion>) {
  const estados = new Map<string, EstadoConversacion>();
  const entradas: { temas?: string[] }[] = [];
  const interpretador: InterpretadorConversacion | undefined = lectura ? {
    prioritario: true,
    interpretar: async (entrada) => {
      entradas.push(entrada);
      return { motor: "openai", modelo: "m", lectura: { intencion: "desconocida", servicio: null, barbero: null, fecha: null, hora: null, ...lectura } };
    },
  } : undefined;
  const conversar = new ConversarWhatsapp({
    catalogo: { ejecutar: async () => catalogo },
    disponibilidad: { ejecutar: async (e: { fecha: string }) => ({ fecha: e.fecha, zonaHoraria: "America/La_Paz", horarios: [] }) } as never,
    crear: { ejecutar: async () => { throw new Error("no"); } } as never,
    reservas: {} as never, listar: async () => [], reloj: { ahora: () => new Date("2027-01-05T19:00:00Z") },
    conversaciones: {
      async procesar(clave, _ahora, decidir) {
        const k = JSON.stringify(clave);
        const respuesta = await decidir(estados.get(k) ?? { paso: "menu" });
        estados.set(k, respuesta.estado);
        return respuesta;
      },
    } satisfies ConversacionesWhatsapp,
    interpretador,
    guion: {
      publicado: async () => CONTENIDO_VACIO,
      contexto: async () => ({ ficha: fichaBase, fotoLocal: null, fotosTrabajos: [], fotosBarbero: {}, barberos: 1, sellos: false }),
      ultimaVisita: async () => null, sellos: async () => null, noEntendida: async () => undefined, guardarFotoReferencia: async () => undefined,
    },
  } as never);
  const ejecutar = (texto: string) => conversar.ejecutar({ texto, barberiaId: "b1", slug: "filo", interlocutor: CLIENTE, telefono: CLIENTE, canal: "meta:x",
    nombre: "Juan", ajustes: { ...AJUSTES_WHATSAPP, chatbot: true, funciones: { ...AJUSTES_WHATSAPP.funciones } }, recibidoEn: new Date("2027-01-05T19:00:00Z"),
    enlaceReserva: async () => "https://web/filo", enlaceComoLlegar: "https://web/filo/como-llegar" } as never);
  return { ejecutar, entradas };
}

describe("IA y consulta en la conversación", () => {
  it("lo que nadie entiende queda marcado para consultar al dueño", async () => {
    const r = await bot().ejecutar("se puede pagar en dolares?");
    expect(r.aclaracion).toBe(true);
    expect(r.consultable).toBe("se puede pagar en dolares?");
  });

  it("dentro de la lista de servicios: la pregunta se consulta y un «hola» empieza de nuevo", async () => {
    const b = bot();
    const lista = await b.ejecutar("que servicios tienen?");
    expect(lista.estado.paso).toBe("lista");
    const r = await b.ejecutar("hacen depilacion con hilo");
    expect(r.consultable).toBe("hacen depilacion con hilo");
    const hola = await b.ejecutar("hola");
    expect(hola.aclaracion).toBeFalsy();
    expect(hola.texto).toContain("Te damos la bienvenida");
  });

  it("un «jaja» no se le consulta al dueño", async () => {
    expect((await bot().ejecutar("jajaja")).consultable).toBeUndefined();
  });

  it("la IA recibe los temas del guion y elige la ubicación: responde el guion con los datos reales", async () => {
    const temas = new ResponderGuion().temas(CONTENIDO_VACIO, fichaBase);
    const ubicacion = temas.findIndex((t) => t.id === "ubicacion") + 1;
    const b = bot({ intencion: "tema", tema: ubicacion });
    const r = await b.ejecutar("pasame la ubi porfa");
    expect(b.entradas[0]!.temas).toContain("Pregunta del local: hacen cejas con hilo");
    expect(r.guion?.situacion).toBe("ubicacion");
    expect(r.texto).toContain("Av. Heroínas 123");
    expect(r.motor).toBe("openai");
  });

  it("la IA reconoce una pregunta propia dicha de otra forma", async () => {
    const temas = new ResponderGuion().temas(CONTENIDO_VACIO, fichaBase);
    const b = bot({ intencion: "tema", tema: temas.findIndex((t) => t.id === "propia:0") + 1 });
    const r = await b.ejecutar("depilan cejas con hilito?");
    expect(r.texto).toBe("Sí, Bs 15.");
  });

  it("un tema inventado por la IA no responde nada raro: se aclara", async () => {
    const r = await bot({ intencion: "tema", tema: 99 }).ejecutar("algo totalmente raro");
    expect(r.guion).toBeUndefined();
    expect(r.aclaracion).toBe(true);
  });
});
