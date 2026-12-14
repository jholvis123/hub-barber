import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../src/compartido/dominio/errores/error-dominio.js";
import { AlmacenArchivosDisco } from "../../../src/compartido/infraestructura/almacenamiento/almacen-archivos-disco.js";
import { ActualizarFotoBarbero } from "../../../src/modulos/barberos/aplicacion/casos-uso/actualizar-foto-barbero.js";
import type { FotosBarbero, RepositorioFotosBarbero } from "../../../src/modulos/barberos/aplicacion/puertos/repositorio-fotos-barbero.js";
import { OptimizadorImagenesSharp } from "../../../src/modulos/barberos/infraestructura/imagenes/optimizador-imagenes-sharp.js";

const carpeta = await mkdtemp(join(tmpdir(), "fotos-"));
afterAll(() => rm(carpeta, { recursive: true, force: true }));

/** PNG transparente de 2000x3000 con un cuadrado de color. */
async function pngDePrueba(): Promise<Uint8Array> {
  const cuadrado = await sharp({ create: { width: 400, height: 400, channels: 4, background: "#FF6A13" } }).png().toBuffer();
  return new Uint8Array(
    await sharp({ create: { width: 2000, height: 3000, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: cuadrado, top: 100, left: 100 }])
      .png()
      .toBuffer(),
  );
}

function repoEnMemoria(): RepositorioFotosBarbero & { filas: Map<string, FotosBarbero> } {
  const filas = new Map<string, FotosBarbero>([["barbero-1", { retrato: null, cuerpo: null }]]);
  return {
    filas,
    obtener: async (barberiaId, barberoId) => (barberiaId === "barberia-1" ? (filas.get(barberoId) ?? null) : null),
    guardar: async (barberoId, tipo, clave) => {
      filas.set(barberoId, { ...filas.get(barberoId)!, [tipo]: clave });
    },
  };
}

let n = 0;
const ids = { nuevo: () => `0000000${++n}-aaaa-bbbb-cccc-dddddddddddd` };

describe("almacén de archivos en disco", () => {
  const almacen = new AlmacenArchivosDisco(carpeta, "/archivos/");

  it("arma la URL pública con el prefijo y escapa los nombres", () => {
    expect(almacen.urlPublica("barberias/a b/foto.webp")).toBe("/archivos/barberias/a%20b/foto.webp");
  });

  it("no deja escribir fuera de su carpeta", async () => {
    await expect(almacen.guardar("../fuera.txt", new Uint8Array([1]))).rejects.toThrow(/inválida/);
    await expect(almacen.guardar("/etc/fuera.txt", new Uint8Array([1]))).rejects.toThrow(/inválida/);
  });
});

describe("actualizar foto de barbero", () => {
  const archivos = new AlmacenArchivosDisco(carpeta, "/archivos");
  const nuevoCaso = (fotos = repoEnMemoria()) => ({
    fotos,
    caso: new ActualizarFotoBarbero({ fotos, optimizador: new OptimizadorImagenesSharp(), archivos, ids }),
  });

  it("reduce la foto, la guarda como WebP transparente y anota la clave", async () => {
    const { fotos, caso } = nuevoCaso();
    const r = await caso.ejecutar({ barberiaId: "barberia-1", barberoId: "barbero-1", tipo: "cuerpo", datos: await pngDePrueba() });

    expect(r.clave).toMatch(/^barberias\/barberia-1\/barberos\/barbero-1\/cuerpo-[0-9a-f]{8}\.webp$/);
    expect(r.url).toBe(`/archivos/${r.clave}`);
    expect(fotos.filas.get("barbero-1")?.cuerpo).toBe(r.clave);

    const meta = await sharp(await readFile(join(carpeta, r.clave))).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.hasAlpha).toBe(true);
    expect(meta.height).toBe(1200); // 3000 -> 1200 sin deformar
    expect(meta.width).toBe(800);
  });

  it("al cambiar la foto borra la versión anterior", async () => {
    const { caso } = nuevoCaso();
    const datos = await pngDePrueba();
    const primera = await caso.ejecutar({ barberiaId: "barberia-1", barberoId: "barbero-1", tipo: "retrato", datos });
    const segunda = await caso.ejecutar({ barberiaId: "barberia-1", barberoId: "barbero-1", tipo: "retrato", datos });

    expect(segunda.clave).not.toBe(primera.clave);
    const quedan = await readdir(join(carpeta, "barberias/barberia-1/barberos/barbero-1"));
    expect(quedan.filter((f) => f.startsWith("retrato-"))).toEqual([segunda.clave.split("/").pop()]);
  });

  it("rechaza archivos que no son imágenes", async () => {
    const { caso } = nuevoCaso();
    const datos = new TextEncoder().encode("esto no es una imagen");
    await expect(caso.ejecutar({ barberiaId: "barberia-1", barberoId: "barbero-1", tipo: "retrato", datos })).rejects.toThrow(ErrorValidacion);
  });

  it("no toca barberos de otra barbería", async () => {
    const { caso } = nuevoCaso();
    await expect(
      caso.ejecutar({ barberiaId: "otra", barberoId: "barbero-1", tipo: "retrato", datos: await pngDePrueba() }),
    ).rejects.toThrow(ErrorNoEncontrado);
  });
});
