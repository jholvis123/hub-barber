import { afterEach, expect, it, vi } from "vitest";
import { InterpretadorDeepSeek, InterpretadorGemini, InterpretadorOpenAI } from "../../../src/infrastructure/mensajeria/ia/interpretadores-http.js";
import { InterpretarConLimites } from "../../../src/application/bot-whatsapp/casos/interpretar-con-limites.js";
import type { EntradaInterpretacion } from "../../../src/application/bot-whatsapp/puertos/interpretador-conversacion.js";

afterEach(() => vi.unstubAllGlobals());

const entrada: EntradaInterpretacion = {
  mensaje: "oye tienen para mañna a las 9?", hoy: "2026-12-19", zonaHoraria: "America/La_Paz",
  servicios: ["Corte"], barberos: ["Alex"], contexto: { paso: "menu", intencion: null, servicio: null, barbero: null, fecha: null, hora: null },
};
const lectura = { intencion: "horarios", servicio: null, barbero: null, fecha: "2026-12-20", hora: "09:00" };
const base = { clave: "clave-ficticia", timeoutMs: 1000, maxEntrada: 6000, maxSalida: 192 };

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
  expect(cerrar).toHaveBeenCalledWith({ barberiaId: "otra", dia: new Date("2026-12-20T00:00Z"), proveedor: "deepseek", reservaTokens: 1000 },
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
