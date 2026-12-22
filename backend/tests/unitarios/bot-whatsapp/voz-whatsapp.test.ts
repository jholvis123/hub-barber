import { execFileSync } from "node:child_process";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CanalWhatsappCloud } from "../../../src/infrastructure/mensajeria/whatsapp/canal-whatsapp-cloud.js";
import { prepararNotaVoz, transcribirVozGroq } from "../../../src/infrastructure/mensajeria/ia/transcribir-voz-groq.js";
import { mensajesDesdeWebhook } from "../../../src/api/http/bot-whatsapp/webhook.mapeador.js";
import { esquemaWebhook } from "../../../src/api/http/bot-whatsapp/webhook.esquemas.js";

const audio = (segundos: number) => execFileSync(ffmpeg.path, [
  "-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
  "-t", String(segundos), "-ac", "1", "-c:a", "libopus", "-f", "ogg", "pipe:1",
]);

afterEach(() => vi.unstubAllGlobals());

describe("notas de voz de WhatsApp", () => {
  it("conserva solo el identificador de Meta en el evento normalizado", () => {
    const evento = esquemaWebhook.parse({ object: "whatsapp_business_account", entry: [{ id: "12345", changes: [{ field: "messages", value: {
      metadata: { phone_number_id: "23456" },
      messages: [{ id: "wamid.voz", type: "audio", from: "59170000000", timestamp: String(Math.floor(Date.now() / 1000)),
        audio: { id: "34567", url: "https://example.invalid/audio" } }],
    } }] }] });
    expect(mensajesDesdeWebhook(evento)).toMatchObject([{ tipo: "audio", audioId: "34567", texto: null, botonId: null }]);
    expect(mensajesDesdeWebhook(evento)[0]).not.toHaveProperty("url");
  });

  it("decodifica Ogg Opus hasta 60 segundos y rechaza datos inválidos o notas más largas", async () => {
    const nota = await prepararNotaVoz(audio(60));
    expect(nota?.segundos).toBeCloseTo(60);
    expect(nota?.wav.toString("ascii", 0, 4)).toBe("RIFF");
    expect(await prepararNotaVoz(Buffer.from("No es audio"))).toBeNull();
    expect(await prepararNotaVoz(audio(61))).toBeNull();
  });

  it("restringe la descarga al número receptor y rechaza una URL fuera del origen de Meta", async () => {
    const fetchFalso = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ id: "34567", mime_type: "audio/ogg", file_size: 100, url: "https://example.invalid/audio" }),
    );
    vi.stubGlobal("fetch", fetchFalso);
    const canal = new CanalWhatsappCloud({ token: "meta-ficticio", versionApi: "v25.0" });
    expect(await canal.descargarNotaVoz("23456", "34567")).toBeUndefined();
    expect(fetchFalso).toHaveBeenCalledExactlyOnceWith("https://graph.facebook.com/v25.0/34567?phone_number_id=23456",
      expect.objectContaining({ redirect: "error" }));
  });

  it("descarga fotos de referencia sin aceptar notas de voz como fotos", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const fetchFalso = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ mime_type: "image/jpeg", file_size: bytes.length, url: "https://lookaside.fbsbx.com/foto" }))
      .mockResolvedValueOnce(new Response(bytes, { headers: { "content-type": "image/jpeg" } }))
      .mockResolvedValueOnce(Response.json({ mime_type: "audio/ogg", file_size: bytes.length, url: "https://lookaside.fbsbx.com/voz" }));
    vi.stubGlobal("fetch", fetchFalso);
    const canal = new CanalWhatsappCloud({ token: "meta-ficticio", versionApi: "v25.0" });
    const foto = await canal.descargar("23456", "34567");
    expect(foto?.tipo).toBe("image/jpeg");
    expect([...foto!.datos]).toEqual([...bytes]);
    expect(await canal.descargar("23456", "45678")).toBeNull();
    expect(fetchFalso).toHaveBeenCalledTimes(3);
  });

  it("envía únicamente el WAV al proveedor y tolera un fallo de Groq sin usar otro proveedor", async () => {
    const fetchFalso = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ text: "¿Hay campo el domingo?" }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await transcribirVozGroq("groq-ficticio", Buffer.from("wav de prueba"))).toBe("¿Hay campo el domingo?");
    await expect(transcribirVozGroq("groq-ficticio", Buffer.from("wav de prueba"), "whisper-large-v3")).rejects.toMatchObject({ codigo: "429" });
    const [url, peticion] = fetchFalso.mock.calls[0]!;
    expect(url).toBe("https://api.groq.com/openai/v1/audio/transcriptions");
    expect([...(peticion?.body as FormData).keys()]).toEqual(["file", "model", "language", "temperature"]);
    expect((peticion?.body as FormData).get("model")).toBe("whisper-large-v3-turbo");
    expect((peticion?.body as FormData).get("language")).toBe("es");
    expect((peticion?.body as FormData).get("temperature")).toBe("0");
    expect((fetchFalso.mock.calls[1]?.[1]?.body as FormData).get("model")).toBe("whisper-large-v3");
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });
});
