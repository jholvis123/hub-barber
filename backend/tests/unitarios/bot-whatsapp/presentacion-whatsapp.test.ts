import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorReglaNegocio } from "../../../src/domain/compartido/error-dominio.js";
import { AtenderMensajeEntrante } from "../../../src/application/bot-whatsapp/casos/atender-mensaje-entrante.js";
import type { ConversarWhatsapp } from "../../../src/application/bot-whatsapp/casos/conversar-whatsapp.js";
import type { MensajeEntrante } from "../../../src/application/bot-whatsapp/mensajes/mensaje-entrante.js";
import { ajustarLimites, type MensajeSaliente } from "../../../src/application/bot-whatsapp/mensajes/mensaje-saliente.js";
import { comandoDeBoton, listaMasOpciones, respuestaConOpciones, bienvenidaWebPrimero } from "../../../src/application/bot-whatsapp/mensajes/presentacion.js";
import { AJUSTES_WHATSAPP, type AjustesWhatsapp } from "../../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import type { BarberiaMensajeria } from "../../../src/application/bot-whatsapp/puertos/directorio-barberias.js";
import type { RespuestaConversacion } from "../../../src/application/bot-whatsapp/puertos/conversaciones-whatsapp.js";
import { CanalWhatsappCloud } from "../../../src/infrastructure/mensajeria/whatsapp/canal-whatsapp-cloud.js";
import { MediosWhatsapp } from "../../../src/infrastructure/mensajeria/whatsapp/medios-whatsapp.js";
import { dibujarTarjetaSellos } from "../../../src/infrastructure/tarjetas/tarjeta-sellos.js";

const PHONE_NUMBER_ID = "100000000000001";
const PARA = "+12025550101";
const ajustes: AjustesWhatsapp = { ...AJUSTES_WHATSAPP, chatbot: true, presentacion: { interactivos: true, imagenes: "todas" } };
const barberia: BarberiaMensajeria = {
  id: "b1", slug: "demo", nombre: "Barbería Demo", direccion: "Av. Siempre Viva 123", zonaHoraria: "America/La_Paz",
  phoneNumberId: PHONE_NUMBER_ID, temaId: "base", colorPrimario: "#1a1a1a", fotoEntrada: "barberias/b1/entrada.webp", ajustesWhatsapp: ajustes,
};
/** Mensaje con botones y la foto del local, para probar el envío de imágenes del canal. */
const tarjetaConFoto = (): MensajeSaliente => ({ tipo: "botones", cuerpo: "Hola", imagen: { clave: barberia.fotoEntrada!, fondo: "#1a1a1a" },
  botones: [{ id: "m:reservar", titulo: "Agendar cita" }, { id: "m:servicios", titulo: "Servicios y precios" }, { id: "m:opciones", titulo: "Más opciones" }] });

/** WebP con transparencia, como las fotos que guarda la plataforma. */
const fotoWebp = () => sharp({ create: { width: 40, height: 30, channels: 4, background: { r: 200, g: 0, b: 0, alpha: 0.5 } } }).webp().toBuffer();

afterEach(() => vi.unstubAllGlobals());

describe("canal de Meta con listas y fotos del almacén", () => {
  it("arma la lista interactiva con secciones, filas y cabecera de texto", async () => {
    const pedir = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ messages: [{ id: "wamid.lista" }] }));
    vi.stubGlobal("fetch", pedir);
    await new CanalWhatsappCloud({ token: "t", versionApi: "v25.0" }).enviar(PHONE_NUMBER_ID, PARA, listaMasOpciones(barberia));
    const cuerpo = JSON.parse(String(pedir.mock.calls[0]![1]?.body));
    expect(cuerpo.interactive).toMatchObject({
      type: "list", header: { type: "text", text: "Barbería Demo" },
      action: { button: "Ver opciones", sections: [{ title: "Tus citas" }, { title: "El local" }] },
    });
    const filas = cuerpo.interactive.action.sections.flatMap((s: { rows: unknown[] }) => s.rows);
    expect(filas).toContainEqual({ id: "m:citas", title: "Mis citas", description: "Las citas que tienes agendadas" });
    expect(filas.length).toBeLessThanOrEqual(10);
  });

  it("convierte la foto WebP a JPEG, la sube una vez y reutiliza su id", async () => {
    const leer = vi.fn().mockResolvedValue(new Uint8Array(await fotoWebp()));
    const pedir = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ id: "media-local" }))
      .mockImplementation(async () => Response.json({ messages: [{ id: "wamid.saludo" }] }));
    vi.stubGlobal("fetch", pedir);
    const canal = new CanalWhatsappCloud({ token: "t", versionApi: "v25.0", medios: new MediosWhatsapp({ leer }) });
    const saludo = tarjetaConFoto();

    await canal.enviar(PHONE_NUMBER_ID, PARA, saludo);
    await canal.enviar(PHONE_NUMBER_ID, PARA, saludo);

    expect(leer).toHaveBeenCalledOnce();
    expect(pedir).toHaveBeenCalledTimes(3);
    const archivo = (pedir.mock.calls[0]![1]?.body as FormData).get("file") as Blob;
    expect(archivo.type).toBe("image/jpeg");
    expect((await sharp(Buffer.from(await archivo.arrayBuffer())).metadata()).format).toBe("jpeg");
    for (const [, opciones] of pedir.mock.calls.slice(1)) {
      expect(JSON.parse(String(opciones?.body)).interactive).toMatchObject({
        type: "button", header: { type: "image", image: { id: "media-local" } },
        action: { buttons: [{ reply: { id: "m:reservar" } }, { reply: { id: "m:servicios" } }, { reply: { id: "m:opciones" } }] },
      });
    }
  });

  it("si Meta rechaza la foto, envía el mismo mensaje sin ella", async () => {
    const leer = vi.fn().mockResolvedValue(new Uint8Array(await fotoWebp()));
    const pedir = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ id: "media-vencido" }))
      .mockResolvedValueOnce(Response.json({ error: { code: 131053 } }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ messages: [{ id: "wamid.sin-foto" }] }));
    vi.stubGlobal("fetch", pedir);
    const canal = new CanalWhatsappCloud({ token: "t", versionApi: "v25.0", medios: new MediosWhatsapp({ leer }) });

    expect(await canal.enviar(PHONE_NUMBER_ID, PARA, tarjetaConFoto())).toEqual({ waMessageId: "wamid.sin-foto" });
    expect(JSON.parse(String(pedir.mock.calls[2]![1]?.body)).interactive.header).toBeUndefined();
  });

  it("sin la foto en el almacén, el mensaje sale sin cabecera", async () => {
    const pedir = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ messages: [{ id: "wamid.x" }] }));
    vi.stubGlobal("fetch", pedir);
    const canal = new CanalWhatsappCloud({ token: "t", versionApi: "v25.0", medios: new MediosWhatsapp({ leer: async () => null }) });
    await canal.enviar(PHONE_NUMBER_ID, PARA, tarjetaConFoto());
    expect(pedir).toHaveBeenCalledOnce();
    expect(JSON.parse(String(pedir.mock.calls[0]![1]?.body)).interactive.header).toBeUndefined();
  });

  it("envía la tarjeta de sellos como PNG con un resumen legible separado", async () => {
    const png = await dibujarTarjetaSellos({ barberia: "La Mafia", sellos: 4, meta: 6, premio: "Corte gratis", premioListo: false });
    expect((await sharp(png).metadata()).format).toBe("png");
    const pedir = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ id: "media-sellos" }))
      .mockResolvedValueOnce(Response.json({ messages: [{ id: "wamid.sellos" }] }));
    vi.stubGlobal("fetch", pedir);
    await new CanalWhatsappCloud({ token: "t", versionApi: "v25.0" }).enviar(PHONE_NUMBER_ID, PARA,
      { tipo: "imagen", cuerpo: "Tu tarjeta: 4/6 sellos", imagen: png });
    expect(JSON.parse(String(pedir.mock.calls[1]![1]?.body))).toMatchObject({
      type: "image", image: { id: "media-sellos", caption: "Tu tarjeta: 4/6 sellos" },
    });
  });

  it("recorta botones y filas a los límites de WhatsApp", () => {
    const ajustado = ajustarLimites({ tipo: "botones", cuerpo: "Hola", botones: [
      { id: "a", titulo: "Un título demasiado largo para un botón" }, { id: "b", titulo: "B" }, { id: "c", titulo: "C" }, { id: "d", titulo: "D" },
    ] }) as Extract<MensajeSaliente, { tipo: "botones" }>;
    expect(ajustado.botones).toHaveLength(3);
    expect([...ajustado.botones[0]!.titulo].length).toBeLessThanOrEqual(20);
    const lista = ajustarLimites({ tipo: "lista", cuerpo: "x", textoBoton: "Ver", secciones: [
      { filas: Array.from({ length: 8 }, (_, i) => ({ id: `a${i}`, titulo: `Fila ${i}` })) },
      { filas: Array.from({ length: 8 }, (_, i) => ({ id: `b${i}`, titulo: `Fila ${i}` })) },
    ] }) as Extract<MensajeSaliente, { tipo: "lista" }>;
    expect(lista.secciones.flatMap((s) => s.filas)).toHaveLength(10);
  });
});

describe("saludo con botones en la conversación", () => {
  function preparar(respuesta: Partial<RespuestaConversacion>, conAjustes = ajustes,
    dependencias: Partial<ConstructorParameters<typeof AtenderMensajeEntrante>[0]> = {}) {
    const enviados: MensajeSaliente[] = [];
    const ejecutar = vi.fn(async () => ({ estado: { paso: "menu" }, texto: "¡Buenas! ¿En qué te puedo ayudar?", ...respuesta }) as RespuestaConversacion);
    const conversar = { ejecutar, registrarEnvio: vi.fn() } as unknown as ConversarWhatsapp;
    const datos = { ...barberia, ajustesWhatsapp: conAjustes };
    const atender = new AtenderMensajeEntrante({
      directorio: { porPhoneNumberId: async () => datos, porId: async () => datos, contactosEquipo: async () => [],
        telefonoDueno: async () => null, esDelEquipo: async () => false },
      registro: { registrarEntrante: async () => true, registrarSaliente: async () => {}, ultimoEntrante: async () => null },
      reservas: { obtener: async () => null, confirmar: async () => {}, cancelar: async () => {} },
      firmador: { firmarInvitacion: async () => "token" } as never,
      enviador: { enviar: async (_b: unknown, _t: string, m: MensajeSaliente) => { enviados.push(m); return true; } } as never,
      config: { urlFrontend: "https://reservas.example.invalid" },
      fotoServicio: async () => ({ clave: "barberias/b1/servicio.webp" }),
      conversar,
      ...dependencias,
    });
    const recibir = (m: Partial<MensajeEntrante>) => atender.ejecutar({
      phoneNumberId: PHONE_NUMBER_ID, telefono: PARA, nombrePerfil: "Ana", waMessageId: `wamid.${Math.random()}`,
      tipo: "texto", texto: "hola", botonId: null, recibidoEn: new Date(), ...m,
    } as MensajeEntrante);
    return { enviados, ejecutar, recibir };
  }

  it("responde el saludo con la foto del local y tres botones", async () => {
    const c = preparar({ vista: "menu" });
    await c.recibir({});
    // Web primero: arriba la foto del local con «Reservar en la web»; debajo, las opciones para conversar.
    expect(c.enviados[0]).toMatchObject({ tipo: "enlace", textoBoton: "Reservar en la web", imagen: { clave: barberia.fotoEntrada, fondo: "#1a1a1a" } });
    expect((c.enviados[0] as Extract<MensajeSaliente, { tipo: "enlace" }>).url).toContain("https://reservas.example.invalid/");
    expect((c.enviados[0] as Extract<MensajeSaliente, { tipo: "enlace" }>).cuerpo).toContain("*Barbería Demo*");
    expect((c.enviados[1] as Extract<MensajeSaliente, { tipo: "botones" }>).botones.map((b) => b.id)).toEqual(["m:servicios", "m:horarios", "m:opciones"]);
  });

  it("sin ajuste guardado, usa los botones y la foto (encendido por defecto)", async () => {
    const c = preparar({ vista: "menu" }, { ...ajustes, presentacion: undefined });
    await c.recibir({});
    expect(c.enviados[0]).toMatchObject({ tipo: "enlace", imagen: { clave: barberia.fotoEntrada } });
    expect(c.enviados[1]).toMatchObject({ tipo: "botones" });
  });

  it("si no entendió, hace una pregunta sin volver a enviar el menú", async () => {
    const c = preparar({ aclaracion: true, texto: "¿Buscas un corte, un horario o ayuda con una cita?" });
    await c.recibir({ texto: "xyz" });
    expect(c.enviados[0]).toEqual({ tipo: "texto", texto: "¿Buscas un corte, un horario o ayuda con una cita?" });
    expect(c.enviados[0]).not.toHaveProperty("imagen");
  });

  it("con la presentación apagada en el panel, responde con texto", async () => {
    const c = preparar({ vista: "menu" }, { ...ajustes, presentacion: { interactivos: false, imagenes: "ninguna" } });
    await c.recibir({});
    expect(c.enviados[0]).toEqual({ tipo: "texto", texto: "¡Buenas! ¿En qué te puedo ayudar?" });
  });

  it("«Más opciones» abre la lista sin pasar por la conversación", async () => {
    const c = preparar({});
    await c.recibir({ tipo: "boton", texto: "Más opciones", botonId: "m:opciones" });
    expect(c.enviados[0]).toMatchObject({ tipo: "lista", textoBoton: "Ver opciones" });
    expect(c.ejecutar).not.toHaveBeenCalled();
  });

  it("acompaña el precio con la foto del servicio y opciones por chat", async () => {
    const c = preparar({ texto: "Corte: Bs 40", fichaServicio: { id: "s1", nombre: "Corte", imagenUrl: "/foto.webp" },
      tocables: [{ id: "s:reservar:s1", titulo: "Reservar servicio" }] });
    await c.recibir({ texto: "precios" });
    expect(c.enviados[0]).toMatchObject({ tipo: "botones", cuerpo: "Corte: Bs 40", imagen: { clave: "barberias/b1/servicio.webp" },
      botones: [{ id: "s:reservar:s1", titulo: "Reservar servicio" }] });
  });

  it("transcribe solo para una barbería habilitada, deduplica el audio y continúa en el mismo motor", async () => {
    const transcribir = vi.fn().mockResolvedValue({ texto: "¿Hay campo el domingo?" });
    const registrarEntrante = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const deps = {
      transcribir,
      registro: { registrarEntrante, registrarSaliente: async () => {}, ultimoEntrante: async () => null },
      proteccion: { reloj: { ahora: () => new Date() }, control: {
        admitir: async () => ({ operacion: "voz", memoriaMensajes: 5, memoriaHoras: 24 }),
        vigente: async () => true, liberar: async () => {}, avisarCupo: async () => false, registrar: async () => {},
      } },
    };
    const nota = { tipo: "audio" as const, texto: null, audioId: "12345", waMessageId: "wamid.voz" };
    const c = preparar({ texto: "Encontré un horario." }, { ...ajustes, transcribirVoz: true }, deps);
    expect(await c.recibir(nota)).toBe("conversacion-atendida");
    expect(await c.recibir(nota)).toBe("duplicado");
    expect(registrarEntrante).toHaveBeenCalledWith("b1", expect.objectContaining({ texto: "[Nota de voz]" }));
    expect(transcribir).toHaveBeenCalledExactlyOnceWith({ barberiaId: "b1", phoneNumberId: PHONE_NUMBER_ID, destinatario: PARA },
      "voz", "12345", expect.any(Function));
    expect(c.ejecutar).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ desdeVoz: true, texto: "¿Hay campo el domingo?" }));
    const apagado = preparar({}, ajustes, { ...deps, registro: { ...deps.registro, registrarEntrante: async () => true } });
    await apagado.recibir(nota);
    expect(transcribir).toHaveBeenCalledOnce();
    expect(apagado.enviados[0]).toMatchObject({ tipo: "botones", cuerpo: expect.stringContaining("¿Me escribes tu consulta?"),
      botones: expect.arrayContaining([{ id: "m:citas", titulo: "Mis citas" }]) });
  });

  describe("nota de voz con la misma presentación que un texto", () => {
    const deps = (transcripcion: string) => ({
      transcribir: vi.fn().mockResolvedValue({ texto: transcripcion }),
      proteccion: { reloj: { ahora: () => new Date() }, control: {
        admitir: async () => ({ operacion: "voz", memoriaMensajes: 5, memoriaHoras: 24 }),
        vigente: async () => true, liberar: async () => {}, avisarCupo: async () => false, registrar: async () => {},
      } },
    });
    const nota = { tipo: "audio" as const, texto: null, audioId: "12345" };

    it("el audio recibe los botones de la respuesta (Sí / No), no un texto plano", async () => {
      const c = preparar({ texto: "¿Confirmas tu cita?", tocables: [{ id: "c:si:x", titulo: "Sí, confirmar" }, { id: "c:no:x", titulo: "No" }] },
        { ...ajustes, transcribirVoz: true }, deps("cancelar mi cita de mañana"));
      await c.recibir(nota);
      expect(c.enviados[0]).toMatchObject({ tipo: "botones", botones: [{ id: "c:si:x" }, { id: "c:no:x" }] });
    });

    it("el saludo por audio recibe la bienvenida con foto y botones", async () => {
      const c = preparar({ vista: "menu" }, { ...ajustes, transcribirVoz: true }, deps("Hola, buenas tardes"));
      await c.recibir(nota);
      expect(c.enviados[0]).toMatchObject({ tipo: "enlace", textoBoton: "Reservar en la web", imagen: { clave: barberia.fotoEntrada } });
      expect(c.enviados[1]).toMatchObject({ tipo: "botones" });
    });

    it("los horarios por audio llegan con el botón a la web y, debajo, opciones para seguir", async () => {
      const c = preparar({ abrirWeb: true, web: { servicioId: "s1", cuerpo: "Estos son los horarios libres…", boton: "Elegir mi hora" } },
        { ...ajustes, transcribirVoz: true }, deps("quería un corte para mañana en la tarde"));
      await c.recibir(nota);
      expect(c.enviados[0]).toMatchObject({ tipo: "enlace", textoBoton: "Elegir mi hora" });
      expect((c.enviados[1] as Extract<MensajeSaliente, { tipo: "botones" }>).botones.map((b) => b.id)).toEqual(["m:servicios", "m:opciones"]);
    });
  });

  it("si WhatsApp rechaza el formato interactivo (400), reintenta una vez como texto", async () => {
    const enviados: MensajeSaliente[] = [];
    const rechazo = Object.assign(new Error("WhatsApp respondió 400"), { estadoHttp: 400 });
    const enviar = vi.fn(async (_b: unknown, _t: string, m: MensajeSaliente) => {
      if (m.tipo !== "texto") throw rechazo;
      enviados.push(m);
      return true;
    });
    const c = preparar({ texto: "Elige", tocables: [{ id: "a", titulo: "Uno" }, { id: "b", titulo: "Dos" }] }, ajustes, { enviador: { enviar } as never });
    expect(await c.recibir({ texto: "horarios" })).toBe("conversacion-atendida");
    expect(enviar).toHaveBeenCalledTimes(2);
    expect(enviados).toEqual([{ tipo: "texto", texto: "Elige" }]);
    // Un 429 no se reintenta en otro formato.
    const limite = vi.fn(async () => { throw Object.assign(new Error("429"), { estadoHttp: 429 }); });
    const d = preparar({ texto: "Elige", tocables: [{ id: "a", titulo: "Uno" }] }, ajustes, { enviador: { enviar: limite } as never });
    await d.recibir({ texto: "horarios" }).catch(() => null);
    expect(limite).toHaveBeenCalledOnce();
  });

  it("envía el enlace web con la foto del local cuando se pide expresamente", async () => {
    const c = preparar({ abrirWeb: true });
    await c.recibir({ texto: "web" });
    expect(c.enviados[0]).toMatchObject({ tipo: "enlace", textoBoton: "Reservar cita", imagen: { clave: barberia.fotoEntrada } });
  });

  it("un botón del menú se resuelve con su comando y por reglas", async () => {
    const c = preparar({ texto: "Tenemos: Corte — Bs 40." });
    await c.recibir({ tipo: "boton", texto: "Servicios y precios", botonId: "m:servicios" });
    expect(c.ejecutar).toHaveBeenCalledWith(expect.objectContaining({ texto: "servicios", motor: "reglas" }));
    expect(c.enviados[0]).toEqual({ tipo: "texto", texto: "Tenemos: Corte — Bs 40." });
  });

  it("solo muestra las opciones activas de la barbería", () => {
    const sinCancelar = { ...barberia, ajustesWhatsapp: { ...ajustes, funciones: { ...ajustes.funciones, cancelaciones: false, reservas: false } } };
    const lista = listaMasOpciones(sinCancelar) as Extract<MensajeSaliente, { tipo: "lista" }>;
    expect(lista.secciones.flatMap((s) => s.filas.map((f) => f.id))).not.toContain("m:cancelar");
    const [enlace, opciones] = bienvenidaWebPrimero(sinCancelar, null, "https://reservas.example.invalid/demo");
    expect(enlace).toMatchObject({ tipo: "enlace", textoBoton: "Reservar en la web" });
    expect((opciones as Extract<MensajeSaliente, { tipo: "botones" }>).botones.map((b) => b.id)).not.toContain("m:reservar");
    expect(comandoDeBoton("m:citas")).toBe("mis citas");
    expect(comandoDeBoton("confirmar:x")).toBeNull();
  });
});

describe("opciones para tocar", () => {
  it("hasta 3 opciones van como botones y más como lista", () => {
    const pocas = respuestaConOpciones("¿Confirmas?", [{ id: "c:si:x", titulo: "Sí, confirmar" }, { id: "c:no:x", titulo: "Otra hora" }]);
    expect(pocas).toMatchObject({ tipo: "botones", cuerpo: "¿Confirmas?" });
    const muchas = respuestaConOpciones("Elige", Array.from({ length: 5 }, (_, i) => ({ id: `o:${i}`, titulo: `Corte ${i}`, descripcion: "Bs 40" })));
    expect(muchas).toMatchObject({ tipo: "lista", textoBoton: "Elegir", secciones: [{ filas: expect.arrayContaining([{ id: "o:0", titulo: "Corte 0", descripcion: "Bs 40" }]) }] });
  });
});

describe("el barbero y el dueño confirman o cancelan desde WhatsApp", () => {
  const RESERVA = "11111111-2222-4333-8444-555555555555";
  const BARBERO = "+59170000001";
  const DUENO = "+59170000002";
  const CLIENTE = "+59170000009";
  function preparar(cambiar = vi.fn(async () => {}), ultimoCliente: Date | null = new Date()) {
    const enviados: { para: string; m: MensajeSaliente }[] = [];
    const reserva = { id: RESERVA, estado: "PENDIENTE", inicio: new Date(Date.now() + 86_400_000), telefono: CLIENTE, nombreCliente: "Ana",
      servicio: "Corte", servicioId: "s1", barberoId: "m1", barbero: "Mateo", precioTexto: "Bs 40", duracionMin: 30 };
    const atender = new AtenderMensajeEntrante({
      directorio: { porPhoneNumberId: async () => barberia, porId: async () => barberia,
        contactosEquipo: async () => [{ rol: "barbero", nombre: "Mateo", telefono: BARBERO }, { rol: "dueno", nombre: null, telefono: DUENO }],
        telefonoDueno: async () => DUENO, esDelEquipo: async (_b: string, t: string) => t === BARBERO || t === DUENO },
      registro: { registrarEntrante: async () => true, registrarSaliente: async () => {}, ultimoEntrante: async () => ultimoCliente },
      reservas: { obtener: async () => reserva as never, confirmar: async () => {}, cancelar: async () => {} },
      firmador: { firmarInvitacion: async () => "token" } as never,
      enviador: { enviar: async (_b: unknown, para: string, m: MensajeSaliente) => { enviados.push({ para, m }); return true; } } as never,
      config: { urlFrontend: "https://reservas.example.invalid" },
      equipo: { cambiar },
    });
    const tocar = (telefono: string, botonId: string) => atender.ejecutar({
      phoneNumberId: PHONE_NUMBER_ID, telefono, nombrePerfil: null, waMessageId: `wamid.${Math.random()}`,
      tipo: "boton", texto: "Confirmar cita", botonId, recibidoEn: new Date(),
    } as MensajeEntrante);
    return { enviados, cambiar, tocar };
  }

  it("el barbero de la cita la confirma y el cliente recibe el aviso", async () => {
    const c = preparar();
    expect(await c.tocar(BARBERO, `eq-confirmar:${RESERVA}`)).toBe("accion-equipo");
    expect(c.cambiar).toHaveBeenCalledWith("b1", RESERVA, "confirmar", { rol: "barbero" });
    expect(c.enviados[0]).toMatchObject({ para: BARBERO, m: { texto: expect.stringContaining("Confirmaste la cita de Ana") } });
    expect(c.enviados[1]).toMatchObject({ para: CLIENTE, m: { texto: expect.stringContaining("confirmó tu cita") } });
  });

  it("el dueño la cancela", async () => {
    const c = preparar();
    await c.tocar(DUENO, `eq-cancelar:${RESERVA}`);
    expect(c.cambiar).toHaveBeenCalledWith("b1", RESERVA, "cancelar", { rol: "dueno" });
    expect(c.enviados).toHaveLength(1);
  });

  it("un número ajeno a la cita no puede cambiarla", async () => {
    const c = preparar();
    await c.tocar("+59170000077", `eq-confirmar:${RESERVA}`);
    expect(c.cambiar).not.toHaveBeenCalled();
    expect(c.enviados[0]?.m).toMatchObject({ texto: "Este número no puede cambiar esa cita." });
  });

  it("si la cita ya no admite el cambio, lo explica", async () => {
    const c = preparar(vi.fn(async () => { throw new ErrorReglaNegocio("ya empezó"); }));
    expect(await c.tocar(BARBERO, `eq-cancelar:${RESERVA}`)).toBe("reserva-no-modificable");
    expect(c.enviados[0]?.m).toMatchObject({ texto: expect.stringContaining("ya no se puede cancelar") });
  });

  it("no escribe al cliente fuera de su ventana de 24 h", async () => {
    const c = preparar(undefined, null);
    await c.tocar(BARBERO, `eq-confirmar:${RESERVA}`);
    expect(c.enviados.map((e) => e.para)).toEqual([BARBERO]);
  });
});
