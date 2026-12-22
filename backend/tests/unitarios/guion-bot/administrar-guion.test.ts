import { describe, expect, it } from "vitest";
import { AdministrarGuion } from "../../../src/application/bot-whatsapp/casos/administrar-guion.js";
import type { VersionGuion } from "../../../src/application/bot-whatsapp/puertos/repositorio-guion.js";
import { CONTENIDO_VACIO, type ContenidoGuion } from "../../../src/domain/guion-bot/guion.js";
import { leerFicha } from "../../../src/domain/guion-bot/ficha-bot.js";

function crear() {
  const versiones: VersionGuion[] = [];
  const auditoria: string[] = [];
  const marcadas: string[] = [];
  let ficha: unknown = {};
  const guion = {
    publicada: async () => versiones.filter((v) => v.publicadaEn).at(-1) ?? null,
    borrador: async () => versiones.find((v) => !v.publicadaEn) ?? null,
    guardarBorrador: async (contenido: ContenidoGuion, autorId: string | null) => {
      let b = versiones.find((v) => !v.publicadaEn);
      if (!b) versiones.push(b = { version: versiones.length + 1, contenido, nota: null, autorId, publicadaEn: null, actualizadoEn: new Date() });
      b.contenido = contenido;
      return b;
    },
    publicar: async (nota: string | null) => {
      const b = versiones.find((v) => !v.publicadaEn)!;
      b.publicadaEn = new Date(); b.nota = nota;
      return b;
    },
    descartarBorrador: async () => { versiones.splice(versiones.findIndex((v) => !v.publicadaEn), 1); },
    historial: async () => versiones.filter((v) => v.publicadaEn).reverse(),
    version: async (n: number) => versiones.find((v) => v.version === n) ?? null,
  };
  const admin = new AdministrarGuion({
    guion,
    fichas: { leer: async (id) => ({ barberiaId: id, nombre: "Filo", direccion: "Av. Arce", referencias: null, ubicacion: true, ficha }),
      guardar: async (_id, f) => { ficha = f; }, todas: async () => [{ barberiaId: "b", nombre: "Filo", direccion: null, referencias: null, ubicacion: false, ficha: {} }] },
    noEntendidas: { grupos: async () => [], marcar: async (n) => { marcadas.push(n); return 2; } },
    datos: { publicado: async () => CONTENIDO_VACIO } as never,
    catalogo: async () => null, ajustes: async () => null, disponibilidad: { ejecutar: async () => ({ fecha: "", zonaHoraria: "", horarios: [] }) },
    archivos: { guardar: async () => {}, eliminar: async () => {}, urlPublica: (c) => `https://archivos/${c}` },
    auditoria: { registrar: async (_a, e) => { auditoria.push(e.accion); } },
    reloj: { ahora: () => new Date("2026-12-22T19:00:00Z") },
    urlFrontend: "https://web",
  });
  return { admin, versiones, auditoria, marcadas, ficha: () => ficha };
}
const actor = { administradorId: "00000000-0000-4000-8000-000000000009", ip: null };

describe("administrar el guion general", () => {
  it("el guion por defecto pasa sus propias pruebas", async () => {
    const { admin } = crear();
    const r = await admin.probar();
    expect(r.errores).toEqual([]);
    expect(r.casos).toBeGreaterThan(100);
  });

  it("borrador, publicar y restaurar", async () => {
    const { admin, auditoria } = crear();
    await admin.guardarBorrador(actor, { situaciones: { pagos: { variantes: { acepta: { texto: "Aceptamos {pagos.lista}." } } } } });
    const vista = await admin.previsualizar({ situacion: "pagos", variante: "acepta" });
    expect(vista.mensaje).toMatchObject({ tipo: "botones", cuerpo: "Aceptamos QR, efectivo y transferencia." });
    const v1 = await admin.publicar(actor, "Textos de pagos");
    expect(v1).toMatchObject({ version: 1, nota: "Textos de pagos" });
    expect((await admin.obtener()).situaciones.find((s) => s.id === "pagos")!.variantes.find((v) => v.id === "acepta")!.editada).toBe(true);
    await admin.restaurar(actor, 1);
    expect((await admin.obtener()).borrador).toMatchObject({ version: 2 });
    expect(auditoria).toEqual(["guion-bot.borrador", "guion-bot.publicar", "guion-bot.restaurar"]);
  });

  it("no guarda variables inventadas ni textos vacíos", async () => {
    const { admin } = crear();
    await expect(admin.guardarBorrador(actor, { situaciones: { pagos: { variantes: { acepta: { texto: "Hola {precio}" } } } } }))
      .rejects.toThrow("{precio} no existe");
    await expect(admin.guardarBorrador(actor, { situaciones: { factura: { variantes: { si: { texto: "  " } } } } }))
      .rejects.toThrow("no puede quedar vacío");
  });

  it("una pregunta no entendida se suma a las frases de una situación", async () => {
    const { admin, marcadas, versiones } = crear();
    await admin.asignar(actor, "se puede con tigo money", "pagos", "se puede con tigo money?");
    expect(versiones[0]!.contenido.situaciones.pagos!.frasesExtra).toEqual(["se puede con tigo money?"]);
    expect(marcadas).toEqual(["se puede con tigo money"]);
    await expect(admin.asignar(actor, "x", "saludo", "x")).rejects.toThrow();
  });

  it("vista previa de las situaciones del equipo", async () => {
    const { admin } = crear();
    const v = await admin.previsualizar({ situacion: "llego_cliente", variante: "pregunta" });
    expect(v.mensaje).toMatchObject({ tipo: "botones", botones: [{ titulo: "Sí, ya está aquí" }, { titulo: "No vino" }] });
  });

  it("ficha: guarda normalizada y dice qué falta", async () => {
    const { admin } = crear();
    const r = await admin.guardarFicha(actor, "b", { pagos: { efectivo: true, qr: false, tarjeta: false, transferencia: false } });
    expect(r.faltantes.obligatorios).toEqual(["horario"]);
    expect(r.ficha).toEqual(leerFicha({ pagos: { efectivo: true } }));
    expect(await admin.estadoFichas()).toEqual([{ barberiaId: "b", nombre: "Filo", faltantes: ["horario", "direccion", "pagos"], opcionales: 10, lista: false }]);
  });
});
