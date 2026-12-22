import { execFile } from "node:child_process";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import { MODELOS_VOZ_GROQ, type ModeloVozGroq } from "../../../application/bot-whatsapp/puertos/configuracion-ia.js";
import { ErrorProveedorIa } from "../../../application/bot-whatsapp/puertos/interpretador-conversacion.js";

const HZ = 16_000;
const MAX_SEGUNDOS = 60;
let decodificacionesActivas = 0;

/** Solo notas Ogg Opus mono. El proceso no usa URLs, archivos temporales ni una shell. */
export async function prepararNotaVoz(ogg: Buffer): Promise<{ wav: Buffer; segundos: number } | null> {
  const inicio = ogg[26] === 1 ? 28 : 0;
  if (!inicio || ogg.toString("ascii", 0, 4) !== "OggS" ||
    ogg.toString("ascii", inicio, inicio + 8) !== "OpusHead" || ogg[inicio + 9] !== 1) return null;
  if (decodificacionesActivas >= 4) return null;
  decodificacionesActivas++;
  const pcm = await new Promise<Buffer | null>((resolver) => {
    const proceso = execFile(ffmpeg.path, [
      "-hide_banner", "-loglevel", "error", "-xerror", "-protocol_whitelist", "pipe", "-f", "ogg", "-i", "pipe:0",
      "-map", "0:a:0", "-vn", "-t", String(MAX_SEGUNDOS + 1), "-ac", "1", "-ar", String(HZ), "-f", "s16le", "pipe:1",
    ], {
      encoding: "buffer", timeout: 4000, maxBuffer: HZ * 2 * (MAX_SEGUNDOS + 1), windowsHide: true,
      env: { SystemRoot: process.env.SystemRoot },
    }, (error, datos) => resolver(error ? null : datos));
    proceso.stdin!.on("error", () => {});
    proceso.stdin!.end(ogg);
  }).finally(() => { decodificacionesActivas--; });
  const segundos = (pcm?.byteLength ?? 0) / (HZ * 2);
  if (!pcm || segundos < 0.2 || segundos > MAX_SEGUNDOS) return null;
  const cabecera = Buffer.alloc(44);
  cabecera.write("RIFF", 0);
  cabecera.writeUInt32LE(pcm.length + 36, 4);
  cabecera.write("WAVEfmt ", 8);
  cabecera.writeUInt32LE(16, 16);
  cabecera.writeUInt16LE(1, 20);
  cabecera.writeUInt16LE(1, 22);
  cabecera.writeUInt32LE(HZ, 24);
  cabecera.writeUInt32LE(HZ * 2, 28);
  cabecera.writeUInt16LE(2, 32);
  cabecera.writeUInt16LE(16, 34);
  cabecera.write("data", 36);
  cabecera.writeUInt32LE(pcm.length, 40);
  return { wav: Buffer.concat([cabecera, pcm]), segundos };
}

export async function transcribirVozGroq(clave: string, wav: Buffer, modelo: ModeloVozGroq = MODELOS_VOZ_GROQ[0]): Promise<string | null> {
  const cuerpo = new FormData();
  cuerpo.set("file", new Blob([new Uint8Array(wav)], { type: "audio/wav" }), "nota.wav");
  cuerpo.set("model", modelo);
  cuerpo.set("language", "es");
  cuerpo.set("temperature", "0");
  const respuesta = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST", headers: { Authorization: `Bearer ${clave}` }, body: cuerpo,
    redirect: "error", signal: AbortSignal.timeout(8000),
  });
  if (!respuesta.ok) {
    await respuesta.body?.cancel().catch(() => {});
    const estado = respuesta.status;
    throw new ErrorProveedorIa(estado === 429 ? "429" : estado === 401 || estado === 403 ? "credencial"
      : estado >= 500 ? "no-disponible" : "solicitud-rechazada");
  }
  const resultado = await respuesta.json() as { text?: unknown };
  const texto = typeof resultado?.text === "string" ? resultado.text.trim() : "";
  return texto && [...texto].length <= 1000 ? texto : null;
}
