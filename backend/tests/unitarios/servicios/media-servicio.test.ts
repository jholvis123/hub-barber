import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { AlmacenArchivosDisco } from "../../../src/infrastructure/archivos/almacen-archivos-disco.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";
import { OptimizadorImagenesSharp } from "../../../src/infrastructure/multimedia/optimizador-imagenes-sharp.js";
import { MediaServicio } from "../../../src/application/servicios/casos/media-servicio.js";
import type { RepositorioMediaServicio } from "../../../src/application/servicios/puertos/repositorio-media-servicio.js";
import { ProcesadorVideoFfmpeg } from "../../../src/infrastructure/multimedia/procesador-video-ffmpeg.js";
import type { MediaGuardada } from "../../../src/domain/servicios/media-servicio.js";

const ejecutar = promisify(execFile);
const carpeta = await mkdtemp(join(tmpdir(), "media-"));
afterAll(() => rm(carpeta, { recursive: true, force: true }));

/** Video de prueba con sonido, de la duración pedida. */
async function videoDePrueba(segundos: number): Promise<Uint8Array> {
  const salida = join(carpeta, `prueba-${segundos}.mp4`);
  await ejecutar(ffmpeg.path, ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=size=1280x720:rate=30:duration=${segundos}`,
    "-f", "lavfi", "-i", `sine=duration=${segundos}`, "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", salida]);
  return new Uint8Array(await readFile(salida));
}

async function duracion(archivo: string): Promise<number> {
  const r = await ejecutar(ffmpeg.path, ["-hide_banner", "-i", archivo]).catch((e: { stderr: string }) => e);
  const m = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(r.stderr)!;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

function repoEnMemoria(): RepositorioMediaServicio & { filas: Map<string, MediaGuardada | null> } {
  const filas = new Map<string, MediaGuardada | null>([["servicio-1", null]]);
  return {
    filas,
    obtener: async (barberiaId, servicioId) => (barberiaId === "barberia-1" && filas.has(servicioId) ? filas.get(servicioId)! : undefined),
    guardar: async (servicioId, media) => void filas.set(servicioId, media),
  };
}

let n = 0;
const ids = { nuevo: () => `0000000${++n}-aaaa-bbbb-cccc-dddddddddddd` };
const auditoria = { registrar: async () => {} };
const actor = { tipo: "admin", id: "admin-1" } as never;

function armar() {
  const repositorio = repoEnMemoria();
  const raiz = join(carpeta, `almacen-${++n}`);
  const archivos = new AlmacenArchivosDisco(raiz, "/archivos/");
  const caso = new MediaServicio({ repositorio, optimizador: new OptimizadorImagenesSharp(), video: new ProcesadorVideoFfmpeg(), archivos, ids, auditoria });
  return { repositorio, raiz, caso };
}

describe("foto o video de un servicio", () => {
  it("recorta el video a 5 s, sin sonido, y guarda una portada", async () => {
    const { repositorio, raiz, caso } = armar();
    await caso.subir(actor, { barberiaId: "barberia-1", servicioId: "servicio-1", tipo: "video", datos: await videoDePrueba(8), inicioSeg: 2 });

    const media = repositorio.filas.get("servicio-1")!;
    expect(media.tipo).toBe("video");
    expect(media.clave).toMatch(/^barberias\/barberia-1\/servicios\/servicio-1\/video-\w+\.mp4$/);
    expect(media.portada).toMatch(/-portada\.webp$/);
    const archivo = join(raiz, media.clave);
    expect(await duracion(archivo)).toBeCloseTo(5, 0);
    const info = await ejecutar(ffmpeg.path, ["-hide_banner", "-i", archivo]).catch((e: { stderr: string }) => e);
    expect(info.stderr).not.toMatch(/Audio:/);
    expect(info.stderr).toMatch(/1080x606/);
  }, 30_000);

  it("rechaza videos más cortos que 5 s o archivos que no son video", async () => {
    const { caso } = armar();
    const base = { barberiaId: "barberia-1", servicioId: "servicio-1", tipo: "video" as const };
    await expect(caso.subir(actor, { ...base, datos: await videoDePrueba(3) })).rejects.toThrow(ErrorValidacion);
    await expect(caso.subir(actor, { ...base, datos: new Uint8Array([1, 2, 3]) })).rejects.toThrow(ErrorValidacion);
  }, 30_000);

  it("una foto nueva reemplaza al video y borra sus archivos", async () => {
    const { repositorio, raiz, caso } = armar();
    const carpetaAlmacen = join(raiz, "barberias/barberia-1/servicios/servicio-1");
    await caso.subir(actor, { barberiaId: "barberia-1", servicioId: "servicio-1", tipo: "video", datos: await videoDePrueba(6) });
    const png = new Uint8Array(await sharp({ create: { width: 2400, height: 1600, channels: 3, background: "#FF6A13" } }).png().toBuffer());
    await caso.subir(actor, { barberiaId: "barberia-1", servicioId: "servicio-1", tipo: "foto", datos: png });

    const media = repositorio.filas.get("servicio-1")!;
    expect(media).toMatchObject({ tipo: "foto", portada: null });
    expect(await readdir(carpetaAlmacen)).toEqual([media.clave.split("/").pop()]);

    await caso.quitar(actor, "barberia-1", "servicio-1");
    expect(repositorio.filas.get("servicio-1")).toBeNull();
    expect(await readdir(carpetaAlmacen)).toEqual([]);
  }, 30_000);

  it("no toca servicios de otra barbería", async () => {
    const { caso } = armar();
    await expect(caso.quitar(actor, "barberia-2", "servicio-1")).rejects.toThrow(ErrorNoEncontrado);
  });
});
