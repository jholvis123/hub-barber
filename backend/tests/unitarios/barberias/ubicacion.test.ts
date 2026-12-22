import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { AlmacenArchivosDisco } from "../../../src/infrastructure/archivos/almacen-archivos-disco.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";
import { OptimizadorImagenesSharp } from "../../../src/infrastructure/multimedia/optimizador-imagenes-sharp.js";
import { FotoEntrada } from "../../../src/application/barberias/casos/foto-entrada.js";
import { aUbicacion, validarUbicacion } from "../../../src/domain/barberias/ubicacion.js";

describe("ubicación de la barbería", () => {
  it("redondea a 6 decimales", () => {
    expect(validarUbicacion({ lat: -17.39351234567, lng: -66.15701234567 })).toEqual({ lat: -17.393512, lng: -66.157012 });
  });

  it("null borra la ubicación", () => {
    expect(validarUbicacion(null)).toBeNull();
  });

  it.each([
    { lat: 91, lng: 0 },
    { lat: 0, lng: -181 },
    { lat: Number.NaN, lng: 10 },
    { lat: 0, lng: 0 },
  ])("rechaza %o", (u) => {
    expect(() => validarUbicacion(u)).toThrow(ErrorValidacion);
  });

  it("sin latitud o longitud no hay ubicación", () => {
    expect(aUbicacion(-17.4, null)).toBeNull();
    expect(aUbicacion(-17.4, -66.1)).toEqual({ lat: -17.4, lng: -66.1 });
  });
});

const actor = { administradorId: "a1", ip: null };

describe("foto de la entrada", () => {
  const raiz = mkdtemp(join(tmpdir(), "entrada-"));
  afterAll(async () => rm(await raiz, { recursive: true, force: true }));

  async function armar(existe = true) {
    const carpeta = await raiz;
    const archivos = new AlmacenArchivosDisco(carpeta, "/archivos");
    const estado: { clave: string | null | undefined } = { clave: existe ? null : undefined };
    const auditados: string[] = [];
    let n = 0;
    const caso = new FotoEntrada({
      repositorio: {
        fotoEntrada: async () => estado.clave,
        guardarFotoEntrada: async (_id, clave) => {
          estado.clave = clave;
        },
      },
      optimizador: new OptimizadorImagenesSharp(),
      archivos,
      ids: { nuevo: () => `${++n}${n}${n}${n}aaaa-bbbb-cccc-dddd-eeeeeeeeeeee` },
      auditoria: { registrar: async (_a, e) => void auditados.push(e.accion) },
    });
    return { caso, estado, auditados, carpeta };
  }

  const jpg = () => sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#335577" } }).jpeg().toBuffer().then((b) => new Uint8Array(b));

  it("la reduce, la guarda y reemplaza la anterior", async () => {
    const { caso, estado, auditados, carpeta } = await armar();
    await caso.subir(actor, "barberia-1", await jpg());
    const primera = estado.clave!;
    expect(primera).toMatch(/^barberias\/barberia-1\/entrada-[0-9a-f]{8}\.webp$/);
    const meta = await sharp(await readFile(join(carpeta, primera))).metadata();
    expect(Math.max(meta.width!, meta.height!)).toBe(1200);

    await caso.subir(actor, "barberia-1", await jpg());
    expect(estado.clave).not.toBe(primera);
    expect(await readdir(join(carpeta, "barberias/barberia-1"))).toEqual([estado.clave!.split("/").pop()]);
    expect(auditados).toEqual(["barberia.foto-entrada", "barberia.foto-entrada"]);
  });

  it("quitar borra el archivo y la clave", async () => {
    const { caso, estado, carpeta } = await armar();
    await caso.subir(actor, "barberia-2", await jpg());
    await caso.quitar(actor, "barberia-2");
    expect(estado.clave).toBeNull();
    expect(await readdir(join(carpeta, "barberias/barberia-2"))).toEqual([]);
  });

  it("rechaza archivos vacíos y barberías que no existen", async () => {
    const vacia = await armar();
    await expect(vacia.caso.subir(actor, "b", new Uint8Array())).rejects.toThrow(ErrorValidacion);
    const inexistente = await armar(false);
    await expect(inexistente.caso.subir(actor, "b", await jpg())).rejects.toThrow(ErrorNoEncontrado);
    await expect(inexistente.caso.quitar(actor, "b")).rejects.toThrow(ErrorNoEncontrado);
  });
});
