import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import { ErrorValidacion } from "../../domain/compartido/error-dominio.js";
import type { ProcesadorVideo, VideoRecortado } from "../../application/servicios/puertos/procesador-video.js";
import { MEDIDAS_MEDIA } from "../../domain/servicios/media-servicio.js";

const ejecutar = promisify(execFile);
const LIMITE_MS = 60_000;
const FACTOR = `min(1,min(${MEDIDAS_MEDIA.anchoMax}/iw,${MEDIDAS_MEDIA.altoMax}/ih))`;
/** Cabe en la caja sin agrandar; lados pares para H.264. */
const ESCALA = `scale='trunc(${FACTOR}*iw/2)*2':'trunc(${FACTOR}*ih/2)*2',setsar=1`;

/** Recorta con ffmpeg: H.264 sin sonido y una portada webp. */
export class ProcesadorVideoFfmpeg implements ProcesadorVideo {
  constructor(private readonly binario: string = ffmpeg.path) {}

  async recortar(datos: Uint8Array, inicioSeg: number, duracionSeg: number): Promise<VideoRecortado> {
    const carpeta = await mkdtemp(join(tmpdir(), "video-"));
    const entrada = join(carpeta, "original");
    const salida = join(carpeta, "corte.mp4");
    const portada = join(carpeta, "portada.webp");
    try {
      await writeFile(entrada, datos);
      const duracion = await this.duracion(entrada);
      if (duracion < duracionSeg - 0.2) throw new ErrorValidacion(`El video debe durar al menos ${duracionSeg} segundos`);
      const inicio = Math.min(inicioSeg, Math.max(0, duracion - duracionSeg));

      await this.correr(["-ss", String(inicio), "-i", entrada, "-t", String(duracionSeg), "-an", "-vf", `${ESCALA},fps=30`,
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-pix_fmt", "yuv420p", "-movflags", "+faststart", salida]);
      await this.correr(["-ss", String(inicio), "-i", entrada, "-frames:v", "1", "-vf", ESCALA, "-quality", "80", portada]);
      return { video: new Uint8Array(await readFile(salida)), portada: new Uint8Array(await readFile(portada)) };
    } finally {
      await rm(carpeta, { recursive: true, force: true });
    }
  }

  /** Lee la duración de la salida de ffmpeg -i. */
  private async duracion(archivo: string): Promise<number> {
    const salida = await ejecutar(this.binario, ["-hide_banner", "-i", archivo], { timeout: LIMITE_MS }).catch((e: { stderr?: string }) => e);
    const texto = "stderr" in salida ? String(salida.stderr ?? "") : "";
    const m = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(texto);
    if (!m || !/Video:/.test(texto)) throw new ErrorValidacion("El archivo no es un video válido");
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }

  private async correr(argumentos: string[]): Promise<void> {
    try {
      await ejecutar(this.binario, ["-v", "error", "-y", ...argumentos], { timeout: LIMITE_MS });
    } catch {
      throw new ErrorValidacion("No se pudo procesar el video. Prueba con otro archivo.");
    }
  }
}
