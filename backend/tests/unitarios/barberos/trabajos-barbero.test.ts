import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { TrabajosBarbero } from "../../../src/application/barberos/casos/trabajos-barbero.js";
import type { RepositorioTrabajosBarbero, TrabajoGuardado } from "../../../src/application/barberos/puertos/repositorio-trabajos-barbero.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";
import { MAX_TRABAJOS_BARBERO, normalizarTituloTrabajo } from "../../../src/domain/barberos/trabajo-barbero.js";
import { AlmacenArchivosDisco } from "../../../src/infrastructure/archivos/almacen-archivos-disco.js";
import { OptimizadorImagenesSharp } from "../../../src/infrastructure/multimedia/optimizador-imagenes-sharp.js";

const carpeta = await mkdtemp(join(tmpdir(), "trabajos-"));
afterAll(() => rm(carpeta, { recursive: true, force: true }));

const actor = { id: "admin-1", rol: "SUPERADMIN" } as never;
const jpg = async () => new Uint8Array(await sharp({ create: { width: 1800, height: 2400, channels: 3, background: "#c98" } }).jpeg().toBuffer());

function repo(): RepositorioTrabajosBarbero & { filas: TrabajoGuardado[] } {
  let filas: TrabajoGuardado[] = [];
  return {
    get filas() { return filas; },
    existeBarbero: async (barberiaId, barberoId) => barberiaId === "barberia-1" && barberoId === "barbero-1",
    listar: async () => [...filas].sort((a, b) => a.orden - b.orden),
    agregar: async (_b, t) => { filas.push(t); },
    quitar: async (_b, id) => { const t = filas.find((x) => x.id === id) ?? null; filas = filas.filter((x) => x.id !== id); return t; },
    ordenar: async (_b, ids) => { filas = filas.map((t) => ({ ...t, orden: ids.indexOf(t.id) })); },
  };
}

let n = 0;
const ids = { nuevo: () => `${String(++n).padStart(8, "0")}-aaaa-bbbb-cccc-dddddddddddd` };

function nuevo() {
  const r = repo();
  const auditadas: string[] = [];
  const caso = new TrabajosBarbero({
    repositorio: r,
    optimizador: new OptimizadorImagenesSharp(),
    archivos: new AlmacenArchivosDisco(carpeta, "/archivos"),
    ids,
    auditoria: { registrar: async (_a, e) => { auditadas.push(e.accion); } },
  });
  return { r, caso, auditadas };
}

describe("trabajos del barbero", () => {
  it("sube la foto reducida, con título, y la devuelve con su URL", async () => {
    const { caso, auditadas } = nuevo();
    const lista = await caso.subir(actor, "barberia-1", "barbero-1", await jpg(), "  Balayage   miel ");
    expect(lista).toHaveLength(1);
    expect(lista[0]!.titulo).toBe("Balayage miel");
    expect(lista[0]!.url).toMatch(/^\/archivos\/barberias\/barberia-1\/barberos\/barbero-1\/trabajos\/.+\.webp$/);
    const archivo = join(carpeta, lista[0]!.url.replace("/archivos/", ""));
    const meta = await sharp(archivo).metadata();
    expect(meta.height).toBeLessThanOrEqual(1400);
    expect(auditadas).toEqual(["barbero.trabajo-subir"]);
  });

  it("no acepta un barbero de otra barbería", async () => {
    const { caso } = nuevo();
    await expect(caso.subir(actor, "otra", "barbero-1", await jpg())).rejects.toBeInstanceOf(ErrorNoEncontrado);
    await expect(caso.listar("barberia-1", "otro")).rejects.toBeInstanceOf(ErrorNoEncontrado);
  });

  it("pone un tope de trabajos", async () => {
    const { caso, r } = nuevo();
    for (let i = 0; i < MAX_TRABAJOS_BARBERO; i++) r.filas.push({ id: `t${i}`, imagen: `x/${i}.webp`, titulo: null, orden: i });
    await expect(caso.subir(actor, "barberia-1", "barbero-1", await jpg())).rejects.toThrow(/hasta 12/);
  });

  it("quita el trabajo y borra su archivo", async () => {
    const { caso } = nuevo();
    const [t] = await caso.subir(actor, "barberia-1", "barbero-1", await jpg());
    const antes = await readdir(join(carpeta, "barberias/barberia-1/barberos/barbero-1/trabajos"));
    expect(await caso.quitar(actor, "barberia-1", "barbero-1", t!.id)).toEqual([]);
    const despues = await readdir(join(carpeta, "barberias/barberia-1/barberos/barbero-1/trabajos"));
    expect(despues.length).toBe(antes.length - 1);
    await expect(caso.quitar(actor, "barberia-1", "barbero-1", t!.id)).rejects.toBeInstanceOf(ErrorNoEncontrado);
  });

  it("reordena solo con la lista completa", async () => {
    const { caso } = nuevo();
    await caso.subir(actor, "barberia-1", "barbero-1", await jpg(), "uno");
    const lista = await caso.subir(actor, "barberia-1", "barbero-1", await jpg(), "dos");
    const al_reves = await caso.ordenar(actor, "barberia-1", "barbero-1", lista.map((t) => t.id).reverse());
    expect(al_reves.map((t) => t.titulo)).toEqual(["dos", "uno"]);
    await expect(caso.ordenar(actor, "barberia-1", "barbero-1", [lista[0]!.id])).rejects.toBeInstanceOf(ErrorValidacion);
  });

  it("normaliza el título", () => {
    expect(normalizarTituloTrabajo("  ")).toBeNull();
    expect(() => normalizarTituloTrabajo("x".repeat(61))).toThrow(ErrorValidacion);
  });
});
