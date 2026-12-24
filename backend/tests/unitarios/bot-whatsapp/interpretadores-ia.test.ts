import { afterEach, expect, it, vi } from "vitest";
import { InterpretadorAnthropic, InterpretadorCloudflare, InterpretadorDeepSeek, InterpretadorGemini, InterpretadorGroq,
  InterpretadorOllama, InterpretadorOpenAI, InterpretadorOpenRouter } from "../../../src/infrastructure/mensajeria/ia/interpretadores-http.js";
import { InterpretarConLimites } from "../../../src/application/bot-whatsapp/casos/interpretar-con-limites.js";
import type { EntradaInterpretacion } from "../../../src/application/bot-whatsapp/puertos/interpretador-conversacion.js";

afterEach(() => vi.unstubAllGlobals());

const entrada: EntradaInterpretacion = {
  mensaje: "oye tienen para mañna a las 9?", hoy: "2026-12-19", zonaHoraria: "America/La_Paz",
  servicios: ["Corte"], barberos: ["Alex"], contexto: { paso: "menu", intencion: null, servicio: null, barbero: null, fecha: null, hora: null },
};
const lectura = { intencion: "horarios", servicio: null, barbero: null, fecha: "2026-12-20", hora: "09:00" };
const base = { clave: "clave-ficticia", timeoutMs: 1000, maxEntrada: 6000, maxSalida: 192 };

it("compacta la personalidad y el prompt largos sin modificar las instrucciones protegidas", async () => {
  const cfg = { ...base, modelo: "qwen/qwen3.8-27b", esquemaEstricto: true };
  const groq = new InterpretadorGroq(cfg);
  const mock = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ choices: [] }));
  vi.stubGlobal("fetch", mock);
  await groq.preparar(entrada)!.ejecutar();
  const largo = { ...entrada, estilo: {
    nombre: "Cerca", tono: "cercano", longitud: "breve", emojis: false,
    personalidad: "á".repeat(1000), guiaDeCortesia: "Privado como estilo. " + "ñ".repeat(1979),
  } };
  const preparada = groq.preparar(largo);
  expect(preparada).not.toBeNull();
  await preparada!.ejecutar();
  const [normal, compactada] = mock.mock.calls.map(([, r]) => JSON.parse(String(r?.body)));
  expect(compactada.messages[0]).toEqual(normal.messages[0]);
  expect(compactada.response_format).toEqual(normal.response_format);
  const datos = JSON.parse(compactada.messages[1].content);
  expect(datos).toMatchObject({ mensaje: entrada.mensaje, contexto: entrada.contexto, estilo: { tono: "cercano" } });
  expect(datos.estilo.guiaDeCortesia?.length ?? 0).toBeLessThan(largo.estilo.guiaDeCortesia.length);
  expect(preparada!.tokensEstimados - cfg.maxSalida).toBeLessThanOrEqual(cfg.maxEntrada);
});

it("recorta recuerdos antiguos antes de exceder la cota, sin cambiar el mensaje actual ni el estado", async () => {
  const reciente = { cliente: "el mismo", asistente: "Quedamos en el corte clásico", intencion: "continuar" };
  const antigua = { cliente: "preferencia antigua ".repeat(32), asistente: "consulta anterior ".repeat(20) };
  const config = { ...base, modelo: "gemini-3.5-flash-lite" };
  const reducido = new InterpretadorGemini(config).preparar({ ...entrada, recuerdosNoConfiables: [reciente] })!;
  const adaptador = new InterpretadorGemini({ ...config, maxEntrada: reducido.tokensEstimados - base.maxSalida });
  const http = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ candidates: [] }));
  vi.stubGlobal("fetch", http);
  await adaptador.preparar({ ...entrada, recuerdosNoConfiables: [antigua, reciente] })?.ejecutar();
  expect(http).toHaveBeenCalledOnce();
  const cuerpo = JSON.parse(String(http.mock.calls[0]![1]?.body));
  expect(JSON.parse(cuerpo.contents[0].parts[0].text)).toMatchObject({
    mensaje: entrada.mensaje, contexto: entrada.contexto, recuerdosNoConfiables: [reciente],
  });
  expect(cuerpo.systemInstruction.parts[0].text).not.toContain(reciente.asistente);
});

it("usa Chat Completions JSON de DeepSeek y mide el uso incluso si la lectura contiene campos no autorizados", async () => {
  const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(lectura) } }], usage: { prompt_tokens: 110, completion_tokens: 30 },
  })).mockResolvedValueOnce(Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ ...lectura, sql: "campo no permitido" }) } }],
    usage: { prompt_tokens: 140, completion_tokens: 35 },
  }));
  vi.stubGlobal("fetch", mock);
  const adaptador = new InterpretadorDeepSeek({ ...base, modelo: "deepseek-flash" });
  expect(await adaptador.preparar(entrada)?.ejecutar()).toEqual({ lectura, tokens: { entrada: 110, salida: 30 } });
  expect(await adaptador.preparar(entrada)?.ejecutar()).toEqual({ lectura: null, tokens: { entrada: 140, salida: 35 } });
  const [url, opciones] = mock.mock.calls[0]!;
  expect(url).toBe("https://api.deepseek.com/chat/completions");
  expect(JSON.parse(String(opciones?.body))).toMatchObject({
    model: "deepseek-flash", thinking: { type: "disabled" }, response_format: { type: "json_object" }, max_tokens: 192,
  });
});

it("usa Responses de OpenAI con esquema estricto y descarta rechazos", async () => {
  const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
    status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(lectura) }] }],
    usage: { input_tokens: 100, output_tokens: 24 },
  })).mockResolvedValueOnce(Response.json({
    status: "completed", output: [{ type: "message", content: [{ type: "refusal", refusal: "sin interpretación" }] }],
    usage: { input_tokens: 100, output_tokens: 6 },
  }));
  vi.stubGlobal("fetch", mock);
  const adaptador = new InterpretadorOpenAI({ ...base, modelo: "gpt-6-luna" });
  expect(await adaptador.preparar(entrada)?.ejecutar()).toEqual({ lectura, tokens: { entrada: 100, salida: 24 } });
  expect(await adaptador.preparar(entrada)?.ejecutar()).toEqual({ lectura: null, tokens: { entrada: 100, salida: 6 } });
  const [url, opciones] = mock.mock.calls[0]!;
  expect(url).toBe("https://api.openai.com/v1/responses");
  expect(JSON.parse(String(opciones?.body))).toMatchObject({
    model: "gpt-6-luna", store: false, max_output_tokens: 192, text: { format: { type: "json_schema", strict: true } },
  });
  expect(JSON.parse(String(opciones?.body))).not.toHaveProperty("tools");
});

it("no llama al proveedor si el cupo del tenant está agotado y contabiliza el uso informado", async () => {
  const reservar = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  const cerrar = vi.fn().mockResolvedValue(undefined);
  const ejecutar = vi.fn().mockResolvedValue({ lectura, tokens: { entrada: 100, salida: 30 } });
  const d = new InterpretarConLimites("deepseek", {
    deepseek: { adaptador: { preparar: () => ({ tokensEstimados: 1000, ejecutar }) }, tarifaEntrada: 0.3, tarifaSalida: 1.2 },
  }, { reservar, cerrar, consultar: async () => [] }, { solicitudes: 4, tokens: 4000 }, { ahora: () => new Date("2026-12-20T23:10Z") });
  expect(await d.interpretar(entrada, { barberiaId: "saturada" })).toMatchObject({ motor: "reglas", fallback: "limite" });
  expect(ejecutar).not.toHaveBeenCalled();
  expect(await d.interpretar(entrada, { barberiaId: "otra" })).toMatchObject({ motor: "deepseek" });
  expect(cerrar).toHaveBeenCalledWith({ barberiaId: "otra", dia: new Date("2026-12-20T00:00Z"), proveedor: "deepseek", origen: "simulacion", reservaTokens: 1000 },
    { tokens: { entrada: 100, salida: 30 }, fallo: false, costoMicrousd: 66 });
});

it("clasifica una caída de Gemini sin devolver secretos ni seguir redirecciones", async () => {
  const mock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ error: { mensaje: "detalle privado" } }, { status: 503 }));
  vi.stubGlobal("fetch", mock);
  const llamada = new InterpretadorGemini({ ...base, modelo: "gemini-3.5-flash-lite" }).preparar(entrada);
  await expect(llamada?.ejecutar()).rejects.toMatchObject({ codigo: "no-disponible", message: "no-disponible" });
  const [url, opciones] = mock.mock.calls[0]!;
  expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
  expect(opciones?.redirect).toBe("error");
  expect(new Headers(opciones?.headers).get("x-goog-api-key")).toBe(base.clave);
  expect(opciones?.body).not.toContain(base.clave);
});

it.each([
  { status: 400, cuerpo: { error: { message: "detalle ficticio" } }, codigo: "solicitud-rechazada" },
  { status: 400, cuerpo: { error: { details: [{ reason: "API_KEY_INVALID" }] } }, codigo: "credencial" },
  { status: 404, cuerpo: {}, codigo: "modelo-no-disponible" },
])("distingue el motivo de rechazo HTTP $status: $codigo", async ({ status, cuerpo, codigo }) => {
  vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(Response.json(cuerpo, { status })));
  const llamada = new InterpretadorGemini({ ...base, modelo: "gemini-3.5-flash-lite" }).preparar(entrada);
  await expect(llamada?.ejecutar()).rejects.toMatchObject({ codigo, message: codigo });
});

const chatOk = { choices: [{ finish_reason: "stop", message: { content: JSON.stringify(lectura) } }],
  usage: { prompt_tokens: 110, completion_tokens: 24 } };
const protocolos = [
  { nombre: "Gemini", Adaptador: InterpretadorGemini, modelo: "gemini-3.5-flash-lite", dominio: "generativelanguage.googleapis.com",
    correcta: { candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(lectura) }] } }], usageMetadata: { promptTokenCount: 110, candidatesTokenCount: 24 } },
    incompleta: { candidates: [{ finishReason: "MAX_TOKENS" }] }, solicitud: { generationConfig: { responseMimeType: "application/json" } } },
  { nombre: "OpenAI", Adaptador: InterpretadorOpenAI, modelo: "gpt-6-luna", dominio: "api.openai.com",
    correcta: { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(lectura) }] }],
      usage: { input_tokens: 110, output_tokens: 24 } },
    incompleta: { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } }, solicitud: { store: false } },
  { nombre: "Claude", Adaptador: InterpretadorAnthropic, modelo: "claude-haiku-5-5", dominio: "api.anthropic.com",
    correcta: { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(lectura) }], usage: { input_tokens: 110, output_tokens: 24 } },
    incompleta: { stop_reason: "max_tokens", content: [] }, solicitud: { output_config: { format: { type: "json_schema" } } } },
  { nombre: "DeepSeek", Adaptador: InterpretadorDeepSeek, modelo: "deepseek-flash", dominio: "api.deepseek.com",
    correcta: chatOk, incompleta: { choices: [{ finish_reason: "length", message: { content: "{" } }] },
    solicitud: { thinking: { type: "disabled" } } },
  { nombre: "Groq", Adaptador: InterpretadorGroq, modelo: "openai/gpt-oss-20b", dominio: "api.groq.com",
    correcta: chatOk, incompleta: { choices: [{ finish_reason: "length", message: { content: "{" } }] },
    solicitud: { response_format: { json_schema: { strict: true } }, reasoning_effort: "low" } },
  { nombre: "Workers AI", Adaptador: InterpretadorCloudflare, modelo: "@cf/meta/llama-3.1-8b-instruct", dominio: "api.cloudflare.com",
    correcta: { success: true, result: { response: lectura, usage: chatOk.usage } }, incompleta: { success: true, result: { response: "{" } },
    solicitud: { response_format: { type: "json_schema", json_schema: { type: "object" } } } },
  { nombre: "OpenRouter", Adaptador: InterpretadorOpenRouter, modelo: "openai/gpt-oss-20b", dominio: "openrouter.ai",
    correcta: chatOk, incompleta: { choices: [{ finish_reason: "length", message: { content: "{" } }] },
    solicitud: { provider: { only: ["groq"], allow_fallbacks: false, require_parameters: true, zdr: true, data_collection: "deny" } } },
  { nombre: "Ollama", Adaptador: InterpretadorOllama, modelo: "qwen3:8b", dominio: "127.0.0.1",
    correcta: { done: true, done_reason: "stop", message: { content: JSON.stringify(lectura) }, prompt_eval_count: 110, eval_count: 24 },
    incompleta: { done: true, done_reason: "length", message: { content: "{" } }, solicitud: { stream: false, think: false, format: { type: "object" } } },
] as const;

it.each(protocolos)("$nombre usa su protocolo y valida respuesta, cortes, autenticación, cuota, saldo y espera", async ({
  Adaptador, modelo, dominio, correcta, incompleta, solicitud,
}) => {
  const config = { ...base, modelo, operador: "groq", baseOllama: "http://127.0.0.1:11434",
    cuentaId: "0123456789abcdef0123456789abcdef", esquemaEstricto: true };
  const llamada = new Adaptador(config).preparar(entrada)!;
  const http = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(correcta)).mockResolvedValueOnce(Response.json(incompleta));
  vi.stubGlobal("fetch", http);
  expect(await llamada.ejecutar()).toMatchObject({ lectura, tokens: { entrada: 110, salida: 24 } });
  expect(await llamada.ejecutar()).toMatchObject({ lectura: null });
  const [url, peticion] = http.mock.calls[0]!;
  expect(new URL(url as string).hostname).toBe(dominio);
  expect(peticion?.redirect).toBe("error");
  const cuerpo = JSON.parse(String(peticion?.body));
  expect(cuerpo).toMatchObject(solicitud);
  expect(cuerpo).not.toHaveProperty("tools");
  expect(String(peticion?.body)).not.toContain(base.clave);
  for (const [status, error, codigo] of [
    [401, {}, "credencial"], [402, {}, "saldo-insuficiente"], [429, {}, "429"],
    [429, { error: { code: "insufficient_quota" } }, "cuota-agotada"], [503, {}, "no-disponible"],
  ] as const) {
    http.mockResolvedValueOnce(Response.json(error, { status }));
    await expect(llamada.ejecutar()).rejects.toMatchObject({ codigo });
  }
  http.mockImplementationOnce(async (_url, opciones) => new Promise((_resolve, reject) => {
    opciones?.signal?.addEventListener("abort", () => reject(opciones.signal?.reason), { once: true });
  }));
  await expect(new Adaptador({ ...config, timeoutMs: 5 }).preparar(entrada)?.ejecutar()).rejects.toMatchObject({ codigo: "timeout" });
});

it("compacta un catálogo largo sin renumerar el servicio, la cita ni una opción recordada", async () => {
  const medidas = vi.fn();
  const grande: EntradaInterpretacion = { ...entrada,
    mensaje: "Ese mismo para el miércoles con Nacho",
    servicios: Array.from({ length: 30 }, (_, i) => i === 26 ? "Corte de referencia" : `Servicio ${i}: ` + "largo ".repeat(16)),
    barberos: Array.from({ length: 30 }, (_, i) => i === 22 ? "Nacho" : `Persona ${i}: ` + "largo ".repeat(16)),
    contexto: { ...entrada.contexto, fecha: "2026-12-23", servicio: 27 },
    opcionesAgenda: ["2026-12-23 10:00 Nacho"],
    estilo: { nombre: "Cerca", tono: "cercano", personalidad: "largo ".repeat(100), longitud: "breve", emojis: false },
  };
  const mock = vi.fn<typeof fetch>().mockResolvedValue(Response.json(chatOk));
  vi.stubGlobal("fetch", mock);
  const llamada = new InterpretadorGroq({ ...base, modelo: "openai/gpt-oss-20b", medirContexto: medidas }).preparar(grande);
  expect(llamada).not.toBeNull();
  await llamada?.ejecutar();
  const datos = JSON.parse(JSON.parse(String(mock.mock.calls[0]?.[1]?.body)).messages[1].content);
  expect(datos).toMatchObject({ contexto: grande.contexto, mensaje: grande.mensaje, opcionesAgenda: grande.opcionesAgenda });
  expect(datos.servicios[26]).toBe("Corte de referencia");
  expect(datos.barberos[22]).toBe("Nacho");
  expect(medidas).toHaveBeenCalledWith(expect.objectContaining({ excedido: 0, catalogo: expect.any(Number), esquema: expect.any(Number) }));
  expect(llamada!.tokensEstimados - base.maxSalida).toBeLessThanOrEqual(base.maxEntrada);
});

it("Ollama solo anuncia las variantes locales del host configurado", async () => {
  const mock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ models: [
    { name: "qwen3:8b" }, { name: "remoto", remote_host: "https://ollama.com" },
  ] }));
  vi.stubGlobal("fetch", mock);
  const ollama = new InterpretadorOllama({ ...base, modelo: "qwen3:8b", baseOllama: "http://127.0.0.1:11434" });
  await expect(ollama.listarModelos()).resolves.toEqual(["qwen3:8b"]);
  expect(mock).toHaveBeenCalledWith("http://127.0.0.1:11434/api/tags", expect.objectContaining({ method: "GET", redirect: "error" }));
});

it("distingue un timeout de Gemini de un rechazo HTTP", async () => {
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (_url, init) => {
    const signal = init?.signal;
    if (!signal) throw new Error("Se esperaba un límite de tiempo");
    await new Promise<void>((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
    throw new Error("El doble no devuelve respuestas");
  }));
  const llamada = new InterpretadorGemini({ ...base, timeoutMs: 10, modelo: "gemini-3.5-flash-lite" }).preparar(entrada);
  await expect(llamada?.ejecutar()).rejects.toMatchObject({ codigo: "timeout" });
});

it("atribuye una respuesta truncada al límite de salida y conserva la medición", async () => {
  vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(Response.json({
    candidates: [{ finishReason: "MAX_TOKENS" }],
    usageMetadata: { promptTokenCount: 110, thoughtsTokenCount: 192 },
  })));
  const llamada = new InterpretadorGemini({ ...base, modelo: "gemini-3.5-flash-lite" }).preparar(entrada);
  await expect(llamada?.ejecutar()).resolves.toMatchObject({
    lectura: null, motivoSalida: "salida-truncada", tokens: { entrada: 110, salida: 192 },
  });
});

it.each([
  { precio: 1 }, { reservaId: "referencia de otro cliente" }, { rol: "SUPERADMIN" }, { intencion: "confirmar" },
])("descarta una salida que excede el contrato (%j)", async (cambio) => {
  const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
    candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({ ...lectura, ...cambio }) }] } }],
  }));
  vi.stubGlobal("fetch", mock);
  const adaptador = new InterpretadorGemini({ ...base, modelo: "gemini-3.5-flash-lite" });
  const guiaDeCortesia = "preferencia ficticia no privilegiada";
  const preparada = adaptador.preparar({ ...entrada, estilo: { nombre: "Prueba", tono: "formal", personalidad: "",
    longitud: "breve", emojis: false, guiaDeCortesia } });
  expect(await preparada?.ejecutar()).toMatchObject({ lectura: null });
  const cuerpo = JSON.parse(String(mock.mock.calls[0]?.[1]?.body));
  expect(cuerpo.systemInstruction.parts[0].text).not.toContain(guiaDeCortesia);
  expect(JSON.parse(cuerpo.contents[0].parts[0].text).estilo.guiaDeCortesia).toBe(guiaDeCortesia);
  expect(cuerpo).not.toHaveProperty("tools");
});

it("redacta texto libre: instrucción aparte de los datos y solo texto terminado", async () => {
  const pedido = { instruccion: "Escribe una frase.", datos: { cliente: "Ana" } };
  const mock = vi.fn<typeof fetch>()
    .mockImplementationOnce(async () => Response.json({ choices: [{ finish_reason: "stop", message: { content: "  ¡Síguenos, Ana!  " } }],
      usage: { prompt_tokens: 20, completion_tokens: 6 } }))
    .mockImplementationOnce(async () => Response.json({ choices: [{ finish_reason: "length", message: { content: "¡Sígue" } }] }))
    .mockImplementationOnce(async () => Response.json({ stop_reason: "end_turn", content: [{ type: "text", text: "Hola Ana" }],
      usage: { input_tokens: 10, output_tokens: 3 } }));
  vi.stubGlobal("fetch", mock);
  const deepseek = new InterpretadorDeepSeek({ ...base, modelo: "deepseek-chat" });
  expect(await deepseek.redactar(pedido)!.ejecutar()).toEqual({ texto: "¡Síguenos, Ana!", tokens: { entrada: 20, salida: 6 } });
  const cuerpo = JSON.parse(String(mock.mock.calls[0]![1]?.body));
  expect(cuerpo.messages).toEqual([{ role: "system", content: "Escribe una frase." }, { role: "user", content: "{\"cliente\":\"Ana\"}" }]);
  expect(cuerpo.response_format).toBeUndefined();
  expect(await deepseek.redactar(pedido)!.ejecutar()).toMatchObject({ texto: null, motivoSalida: "salida-truncada" });
  const anthropic = new InterpretadorAnthropic({ ...base, modelo: "claude-haiku-5-5" });
  expect((await anthropic.redactar(pedido)!.ejecutar()).texto).toBe("Hola Ana");
  expect(new InterpretadorDeepSeek({ ...base, modelo: "deepseek-chat", maxEntrada: 50 }).redactar(pedido)).toBeNull();
});
