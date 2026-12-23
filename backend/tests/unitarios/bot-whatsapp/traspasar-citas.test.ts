import { describe, expect, it, vi } from "vitest";
import { TAREA_VENCE_TRASPASO, TraspasarCitas, type DependenciasTraspasar } from "../../../src/application/bot-whatsapp/casos/traspasar-citas.js";
import type { MensajeSaliente } from "../../../src/application/bot-whatsapp/mensajes/mensaje-saliente.js";
import { AJUSTES_WHATSAPP } from "../../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import type { BarberiaMensajeria } from "../../../src/application/bot-whatsapp/puertos/directorio-barberias.js";
import type { TraspasoCitas } from "../../../src/application/bot-whatsapp/puertos/traspasos-citas.js";
import { idBotonPasar, idBotonReubicar, leerBotonPasar } from "../../../src/domain/guion-bot/bloqueo-chat.js";
import { leerBotonTraspaso } from "../../../src/domain/reservas/reubicacion.js";

const DIEGO = "00000000-0000-4000-8000-000000000001";
const ALE = "00000000-0000-4000-8000-000000000002";
const MATEO = "00000000-0000-4000-8000-000000000003";
const SIN_TEL = "00000000-0000-4000-8000-000000000004";
const DUENO = "+59170000009";
const AHORA = new Date("2026-12-22T12:00:00Z"); // martes 22, 08:00 en La Paz
const FECHA = "2026-12-23";
const A_LAS = (h: number) => new Date(`2026-12-23T${String(h + 4).padStart(2, "0")}:00:00Z`);

const barberia: BarberiaMensajeria = {
  id: "b1", slug: "demo", nombre: "Barbería Demo", direccion: null, zonaHoraria: "America/La_Paz",
  phoneNumberId: "100000000000001", temaId: "base", colorPrimario: "#1a1a1a", fotoEntrada: null,
  ajustesWhatsapp: { ...AJUSTES_WHATSAPP, chatbot: true },
};
const diego = { id: DIEGO, nombre: "Diego Rojas", telefono: "+59170000001" };
const equipo = [
  { id: DIEGO, nombre: "Diego Rojas", telefono: "+59170000001", servicioIds: ["s1", "s2"] },
  { id: ALE, nombre: "Ale Vargas", telefono: "+59170000002", servicioIds: ["s1"] },
  { id: MATEO, nombre: "Mateo Cruz", telefono: "+59170000003", servicioIds: ["s1", "s2"] },
  { id: SIN_TEL, nombre: "Sin Teléfono", telefono: null, servicioIds: ["s1", "s2"] },
];

function preparar() {
  const traspasos = new Map<string, TraspasoCitas>();
  const avisos: { para: string; m: MensajeSaliente }[] = [];
  const citas = [
    { id: "r1", inicio: A_LAS(10), fin: A_LAS(10.5), cliente: "Juan Pérez", telefono: "+59171111111", servicio: "Corte", servicioId: "s1" },
    { id: "r2", inicio: A_LAS(11), fin: A_LAS(11.5), cliente: "Ana Rojas", telefono: "+59172222222", servicio: "Barba", servicioId: "s2" },
  ];
  const d: DependenciasTraspasar = {
    agenda: { citas: async (_b, barberoId) => barberoId === DIEGO ? citas : [], barberosActivos: async () => equipo },
    traspasos: {
      crear: async (t) => {
        if ([...traspasos.values()].some((x) => x.barberoOrigenId === t.barberoOrigenId && x.fecha === t.fecha && x.estado === "pendiente")) return null;
        const id = `00000000-0000-4000-8000-0000000000a${traspasos.size + 1}`;
        traspasos.set(id, { ...t, id, estado: "pendiente" });
        return traspasos.get(id)!;
      },
      obtener: async (_b, id) => traspasos.get(id) ?? null,
      delDia: async (_b, origen, fecha) => [...traspasos.values()].filter((t) => t.barberoOrigenId === origen && t.fecha === fecha),
      pendientePara: async (_b, destino) => [...traspasos.values()].find((t) => t.barberoDestinoId === destino && t.estado === "pendiente") ?? null,
      cerrar: async (_b, id, a) => {
        const t = traspasos.get(id);
        if (t?.estado !== "pendiente") return false;
        t.estado = a;
        return true;
      },
    },
    // Mateo está ocupado a las 11:00; Ale solo hace cortes.
    libre: async (_b, barberoId, _s, inicio) => !(barberoId === MATEO && +inicio === +A_LAS(11)),
    reubicar: { proponer: vi.fn(async () => ({ texto: "Listo. Avisé a tus clientes de mañana.", enviadas: 2, porLlamar: 0 })) },
    bloquear: vi.fn(async () => {}),
    directorio: { telefonoDueno: async () => DUENO },
    avisos: { aEquipo: vi.fn(async (_b, para, m) => { avisos.push({ para, m }); return true; }) },
    cola: { encolar: vi.fn(async () => {}), procesar: async () => {} },
    reloj: { ahora: () => AHORA },
  };
  return { caso: new TraspasarCitas(d), d, traspasos, avisos };
}

const filas = (m: MensajeSaliente) => m.tipo === "lista" ? m.secciones.flatMap((s) => s.filas) : [];
const texto = (m: MensajeSaliente) => m.tipo === "texto" ? m.texto : "cuerpo" in m ? m.cuerpo : "";

describe("el barbero que no viene elige a quién pasar sus citas", () => {
  it("los botones llevan la fecha, el barbero y el motivo", () => {
    expect(leerBotonPasar(idBotonPasar(FECHA))).toEqual({ fecha: FECHA, destinoId: null, motivo: null });
    expect(leerBotonPasar(idBotonPasar(FECHA, MATEO, "salud"))).toEqual({ fecha: FECHA, destinoId: MATEO, motivo: "salud" });
    expect(leerBotonPasar("eq-pasar:2026-12-23:nada")).toBeNull();
  });

  it("muestra los barberos con cuántas citas puede tomar cada uno, sin él ni los que no tienen WhatsApp", async () => {
    const { caso } = preparar();
    const m = await caso.elegir(barberia, diego, FECHA);
    expect(texto(m)).toBe("¿A qué barbero le paso tus 2 citas de mañana (miércoles 23)? Le pregunto primero si puede.");
    expect(filas(m).map((f) => [f.titulo, f.descripcion])).toEqual([
      ["Ale Vargas", "Libre en 1 de 2"], ["Mateo Cruz", "Libre en 1 de 2"], ["Que el sistema elija", "Le propongo a cada cliente el mejor libre"],
    ]);
    expect(filas(m).at(-1)!.id).toBe(idBotonReubicar(FECHA));
  });

  it("le pregunta al elegido con Sí / No, cierra el día y vence en una hora", async () => {
    const t = preparar();
    const r = await t.caso.solicitar(barberia, diego, MATEO, FECHA, "salud");
    expect(texto(r)).toMatch(/^Le pregunté a \*Mateo\* si puede tomar tus citas de mañana \(miércoles 23\)\. Cerré tu agenda de ese día\./);
    const pregunta = t.avisos[0]!;
    expect(pregunta.para).toBe("+59170000003");
    expect(texto(pregunta.m)).toContain("*Diego Rojas* no va a trabajar mañana (miércoles 23) por motivos de salud y quiere pasarte sus citas:");
    expect(texto(pregunta.m)).toContain("• 10:00 · Corte · Juan\n• 11:00 · Barba · Ana _(a esa hora estás ocupado)_");
    expect(pregunta.m.tipo === "botones" && pregunta.m.botones.map((b) => b.titulo)).toEqual(["Sí, las tomo", "No puedo"]);
    expect(t.d.bloquear).toHaveBeenCalledOnce();
    expect(t.d.cola.encolar).toHaveBeenCalledWith(TAREA_VENCE_TRASPASO, expect.anything(),
      expect.objectContaining({ ejecutarEn: new Date(+AHORA + 60 * 60_000) }));
    // Tocar de nuevo no le pregunta a otro barbero a la vez.
    expect(texto(await t.caso.solicitar(barberia, diego, ALE, FECHA, "salud"))).toContain("Ya le estoy preguntando");
    expect(t.avisos).toHaveLength(1);
  });

  it("si el elegido ya no está libre, vuelve a mostrar la lista", async () => {
    const t = preparar();
    const r = await t.caso.solicitar(barberia, diego, SIN_TEL, FECHA, "ninguno");
    expect(texto(r)).toMatch(/^Ese barbero ya no está libre para tus citas\. ¿A qué barbero/);
  });
});

describe("el barbero elegido responde", () => {
  async function pedido() {
    const t = preparar();
    await t.caso.solicitar(barberia, diego, MATEO, FECHA, "personales");
    const pregunta = t.avisos[0]!.m;
    const si = pregunta.tipo === "botones" ? pregunta.botones[0]!.id : "";
    return { ...t, id: leerBotonTraspaso(si)!.traspasoId };
  }

  it("«Sí, las tomo»: se le propone a cada cliente, con él primero, y se avisa al que no viene", async () => {
    const t = await pedido();
    const r = await t.caso.responder(barberia, { id: MATEO, nombre: "Mateo Cruz" }, t.id, true);
    expect(texto(r)).toContain("¡Gracias, Mateo! Avisé por WhatsApp");
    expect(t.d.reubicar.proponer).toHaveBeenCalledWith(barberia, expect.objectContaining({ id: DIEGO }), FECHA, "personales",
      { preferidoId: MATEO, diaCerrado: true });
    expect(t.avisos.at(-1)).toMatchObject({ para: "+59170000001", m: { texto: "✅ *Mateo* aceptó tomar tus citas.\n\nListo. Avisé a tus clientes de mañana." } });
    expect(texto(await t.caso.responder(barberia, { id: MATEO, nombre: "Mateo Cruz" }, t.id, true))).toBe("Ese pedido ya está vencido o quedó resuelto.");
    expect(t.d.reubicar.proponer).toHaveBeenCalledOnce();
  });

  it("solo el barbero elegido puede responder", async () => {
    const t = await pedido();
    expect(texto(await t.caso.responder(barberia, { id: ALE, nombre: "Ale Vargas" }, t.id, true))).toBe("No encontré ese pedido.");
    expect(t.traspasos.get(t.id)!.estado).toBe("pendiente");
  });

  it("«No puedo»: al que no viene le vuelve la lista sin ese barbero", async () => {
    const t = await pedido();
    await t.caso.responder(barberia, { id: MATEO, nombre: "Mateo Cruz" }, t.id, false);
    const aviso = t.avisos.at(-1)!;
    expect(aviso.para).toBe("+59170000001");
    expect(texto(aviso.m)).toMatch(/^\*Mateo\* no puede tomar tus citas\. ¿A qué barbero/);
    expect(filas(aviso.m).map((f) => f.titulo)).toEqual(["Ale Vargas", "Que el sistema elija"]);
    expect(t.d.reubicar.proponer).not.toHaveBeenCalled();
  });

  it("si escribe otra cosa con el pedido pendiente, se le vuelve a mostrar la pregunta", async () => {
    const t = await pedido();
    const m = await t.caso.pendiente(barberia, MATEO);
    expect(texto(m!)).toContain("quiere pasarte sus citas");
    expect(await t.caso.pendiente(barberia, ALE)).toBeNull();
  });

  it("sin respuesta en una hora: lista al que no viene y aviso al dueño", async () => {
    const t = await pedido();
    expect(await t.caso.vencer({ barberiaId: "b1", traspasoId: t.id }, barberia)).toBe(true);
    const [lista, dueno] = t.avisos.slice(-2);
    expect(lista!.para).toBe("+59170000001");
    expect(texto(lista!.m)).toMatch(/^\*Mateo\* no respondió en una hora\. ¿A qué barbero/);
    expect(dueno).toMatchObject({ para: DUENO, m: { texto: expect.stringContaining("le pidió a *Mateo* que tome sus citas, pero no respondió en una hora") } });
    expect(await t.caso.vencer({ barberiaId: "b1", traspasoId: t.id }, barberia)).toBe(false);
    // Una respuesta tardía ya no mueve nada.
    expect(texto(await t.caso.responder(barberia, { id: MATEO, nombre: "Mateo Cruz" }, t.id, true))).toBe("Ese pedido ya está vencido o quedó resuelto.");
  });
});
