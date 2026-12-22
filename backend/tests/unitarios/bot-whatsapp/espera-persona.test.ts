import { describe, expect, it } from "vitest";
import { AtencionWhatsapp, MINUTOS_ESPERA_PERSONA, TAREA_ESPERA_PERSONA, esSaludo } from "../../../src/application/bot-whatsapp/casos/atencion-whatsapp.js";
import type { BandejaWhatsappRepo, ClaveAtencion, HiloWhatsapp } from "../../../src/application/bot-whatsapp/puertos/atencion-whatsapp.js";
import type { BarberiaMensajeria } from "../../../src/application/bot-whatsapp/puertos/directorio-barberias.js";
import type { MensajeSaliente } from "../../../src/application/bot-whatsapp/mensajes/mensaje-saliente.js";
import { AJUSTES_WHATSAPP } from "../../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";

const clave: ClaveAtencion = { barberiaId: "b1", phoneNumberId: "123", destinatario: "+59162586733" };
const barberia = { id: "b1", slug: "filo", nombre: "Filo Barber Club", phoneNumberId: "123", ajustesWhatsapp: { ...AJUSTES_WHATSAPP, chatbot: true } } as unknown as BarberiaMensajeria;

function preparar() {
  let ahora = new Date("2027-01-05T16:36:00Z");
  const hilo: HiloWhatsapp = { ...clave, id: "h1", revision: 0, humana: false, solicitada: false, pausaHasta: null, decisionEn: null,
    avisoEsperaEn: null, actividadEn: ahora };
  const repo = {
    tocar: async () => ({ ...hilo }),
    conHilo: async (_c: ClaveAtencion, f: (h: HiloWhatsapp) => Promise<unknown>) => f({ ...hilo }),
    decidir: async (_c: ClaveAtencion, accion: string, en: Date) => {
      Object.assign(hilo, { humana: accion !== "reanudar", solicitada: accion === "pedir", pausaHasta: null, decisionEn: en, revision: hilo.revision + 1 });
    },
    anotarEspera: async (_c: ClaveAtencion, en: Date) => {
      if (hilo.avisoEsperaEn && hilo.decisionEn && hilo.avisoEsperaEn >= hilo.decisionEn) return false;
      hilo.avisoEsperaEn = en;
      return true;
    },
  } as unknown as BandejaWhatsappRepo;
  const tareas: { nombre: string; datos: unknown; ejecutarEn?: Date }[] = [];
  const enviados: MensajeSaliente[] = [];
  const atencion = new AtencionWhatsapp(repo, { porId: async () => barberia } as never, {} as never,
    { enviar: async (_p: string, _d: string, m: MensajeSaliente) => { enviados.push(m); return { waMessageId: "w" }; } } as never,
    { ahora: () => ahora }, { cola: { encolar: async (nombre, datos, o) => { tareas.push({ nombre, datos, ejecutarEn: o?.ejecutarEn }); }, procesar: async () => {} },
      enlace: async () => "https://web/filo?t=x" });
  const avanzar = (minutos: number) => { ahora = new Date(+ahora + minutos * 60_000); };
  return { atencion, hilo, tareas, enviados, avanzar };
}

describe("espera de una persona", () => {
  it("reconoce saludos y no confunde preguntas", () => {
    for (const t of ["Hola", "holaaa", "Buenos días", "buenas tardes!", "Hola, buen día"]) expect(esSaludo(t), t).toBe(true);
    for (const t of ["hola, cuánto cuesta el corte y la barba juntos?", "quiero una cita", "gracias"]) expect(esSaludo(t), t).toBe(false);
  });

  it("al pedir una persona se programa el fin de la espera en 5 minutos", async () => {
    const p = preparar();
    await p.atencion.pedirPersona(clave);
    expect(p.hilo).toMatchObject({ humana: true, solicitada: true });
    expect(p.tareas[0]).toMatchObject({ nombre: TAREA_ESPERA_PERSONA, ejecutarEn: new Date("2027-01-05T16:41:00Z") });
    expect(MINUTOS_ESPERA_PERSONA).toBe(5);
  });

  it("si nadie del equipo escribe, el bot vuelve y manda la web para reservar", async () => {
    const p = preparar();
    await p.atencion.pedirPersona(clave);
    p.avanzar(5);
    expect(await p.atencion.vencerEspera(p.tareas[0]!.datos as never)).toBe(true);
    expect(p.hilo.humana).toBe(false);
    expect(p.enviados[0]).toMatchObject({ tipo: "enlace", textoBoton: "Reservar en la web", url: "https://web/filo?t=x",
      cuerpo: expect.stringContaining("puedes reservar tu cita directo en la web") });
  });

  it("si el equipo respondió a tiempo, la espera no vence", async () => {
    const p = preparar();
    await p.atencion.pedirPersona(clave);
    p.avanzar(2);
    Object.assign(p.hilo, { solicitada: false, decisionEn: new Date("2027-01-05T16:38:00Z") }); // respondió desde la bandeja
    p.avanzar(3);
    expect(await p.atencion.vencerEspera(p.tareas[0]!.datos as never)).toBe(false);
    expect(p.hilo.humana).toBe(true);
    expect(p.enviados).toHaveLength(0);
  });

  it("mientras espera: avisa una sola vez y «menú» lo devuelve al asistente", async () => {
    const p = preparar();
    await p.atencion.pedirPersona(clave);
    p.avanzar(1);
    expect(await p.atencion.enEspera(clave, barberia, "sigo esperando")).toBe("avisar");
    expect(await p.atencion.enEspera(clave, barberia, "??")).toBeNull();
    expect(await p.atencion.enEspera(clave, barberia, "Menú")).toBe("volver");
    expect(p.hilo.humana).toBe(false);
  });

  it("un saludo con el equipo ausente 5 minutos empieza una conversación nueva", async () => {
    const p = preparar();
    await p.atencion.pedirPersona(clave);
    p.avanzar(1);
    expect(await p.atencion.enEspera(clave, barberia, "Hola")).toBe("avisar"); // el equipo aún puede responder
    p.avanzar(4);
    expect(await p.atencion.enEspera(clave, barberia, "Hola")).toBe("volver");
    expect(p.hilo.humana).toBe(false);
  });

  it("si el equipo tomó la conversación y escribió hace poco, un saludo no lo interrumpe", async () => {
    const p = preparar();
    Object.assign(p.hilo, { humana: true, solicitada: false, decisionEn: new Date("2027-01-05T16:35:00Z") });
    expect(await p.atencion.enEspera(clave, barberia, "hola")).toBeNull();
    p.avanzar(10);
    expect(await p.atencion.enEspera(clave, barberia, "Buenas tardes")).toBe("volver");
  });
});
