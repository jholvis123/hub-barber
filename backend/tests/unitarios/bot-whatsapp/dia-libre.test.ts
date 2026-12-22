import { describe, expect, it, vi } from "vitest";
import { AtenderMensajeEntrante } from "../../../src/application/bot-whatsapp/casos/atender-mensaje-entrante.js";
import type { MensajeEntrante } from "../../../src/application/bot-whatsapp/mensajes/mensaje-entrante.js";
import type { MensajeSaliente } from "../../../src/application/bot-whatsapp/mensajes/mensaje-saliente.js";
import { AJUSTES_WHATSAPP } from "../../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import type { BarberiaMensajeria } from "../../../src/application/bot-whatsapp/puertos/directorio-barberias.js";
import type { CitaEquipo } from "../../../src/application/bot-whatsapp/puertos/agenda-equipo.js";
import { fechaLocal, sumarDias, diaSemana } from "../../../src/domain/compartido/zona-horaria.js";
import { idBotonDiaLibre, leerBotonDiaLibre, leerDiaLibre } from "../../../src/domain/guion-bot/bloqueo-chat.js";
import { normalizarFrase } from "../../../src/domain/guion-bot/guion.js";

const HOY = "2026-12-22"; // martes
const leer = (t: string) => leerDiaLibre(normalizarFrase(t), HOY, diaSemana(HOY));

describe("el barbero avisa que no trabaja un día", () => {
  it("entiende hoy, mañana y días de la semana", () => {
    expect(leer("Hoy no trabajaré")).toBe("2026-12-22");
    expect(leer("hoy no vengo")).toBe("2026-12-22");
    expect(leer("no voy a trabajar")).toBe("2026-12-22");
    expect(leer("estoy enfermo hoy")).toBe("2026-12-22");
    expect(leer("cierra mi agenda hoy")).toBe("2026-12-22");
    expect(leer("Mañana no trabajo")).toBe("2026-12-23");
    expect(leer("pasado mañana no vengo")).toBe("2026-12-24");
    expect(leer("el sábado no vengo")).toBe("2026-12-26");
    expect(leer("el martes no trabajo")).toBe("2026-12-22");
    expect(leer("el lunes me tomo el día")).toBe("2026-12-28");
  });

  it("no confunde un bloqueo de horas ni otras frases", () => {
    expect(leer("bloquea mi tarde")).toBeNull();
    expect(leer("no voy a estar en la mañana")).toBeNull();
    expect(leer("cierra mi agenda en la tarde")).toBeNull();
    expect(leer("bloquea de 14 a 17")).toBeNull();
    expect(leer("hola")).toBeNull();
    expect(leer("mañana a qué hora tengo cita")).toBeNull();
  });

  it("el botón lleva la fecha", () => {
    expect(leerBotonDiaLibre(idBotonDiaLibre("2026-12-26"))).toBe("2026-12-26");
    expect(leerBotonDiaLibre("eq-libre:mañana")).toBeNull();
    expect(leerBotonDiaLibre(null)).toBeNull();
  });
});

describe("día libre por WhatsApp", () => {
  const BARBERO = "+59170000001";
  const DUENO = "+59170000002";
  const barberia: BarberiaMensajeria = {
    id: "b1", slug: "demo", nombre: "Barbería Demo", direccion: null, zonaHoraria: "America/La_Paz",
    phoneNumberId: "100000000000001", temaId: "base", colorPrimario: "#1a1a1a", fotoEntrada: null,
    ajustesWhatsapp: { ...AJUSTES_WHATSAPP, chatbot: true, presentacion: { interactivos: true, imagenes: "todas" } },
  };

  function preparar(citas: CitaEquipo[] = []) {
    const enviados: { para: string; m: MensajeSaliente }[] = [];
    const bloquear = vi.fn(async () => {});
    const diaLibre = vi.fn(async () => true);
    const atender = new AtenderMensajeEntrante({
      directorio: { porPhoneNumberId: async () => barberia, porId: async () => barberia, contactosEquipo: async () => [],
        telefonoDueno: async () => DUENO, esDelEquipo: async (_b: string, t: string) => t === BARBERO },
      registro: { registrarEntrante: async () => true, registrarSaliente: async () => {}, ultimoEntrante: async () => null },
      reservas: { obtener: async () => null, confirmar: async () => {}, cancelar: async () => {} },
      firmador: { firmarInvitacion: async () => "token" } as never,
      enviador: { enviar: async (_b: unknown, para: string, m: MensajeSaliente) => { enviados.push({ para, m }); return true; } } as never,
      config: { urlFrontend: "https://reservas.example.invalid" },
      guion: {
        avisos: { diaLibre } as never,
        datos: { publicado: async () => ({}), contexto: async () => ({ ficha: {} }) } as never,
        agenda: {
          consultas: { barberoPorTelefono: async (_b: string, t: string) => t === BARBERO ? { id: "m1", nombre: "Diego Rojas", telefono: BARBERO } : null,
            citas: async () => citas } as never,
          acciones: { bloquear } as never,
          equipo: {} as never,
        },
      },
    });
    const mandar = (m: Partial<MensajeEntrante>) => atender.ejecutar({
      phoneNumberId: barberia.phoneNumberId, telefono: BARBERO, nombrePerfil: null, waMessageId: `wamid.${Math.random()}`,
      tipo: "texto", texto: "", botonId: null, recibidoEn: new Date(), ...m,
    } as MensajeEntrante);
    return { enviados, bloquear, diaLibre, mandar };
  }
  const manana = () => sumarDias(fechaLocal(new Date(), "America/La_Paz"), 1);

  it("sin citas: pide confirmar, cierra el día y avisa al dueño", async () => {
    const c = preparar();
    expect(await c.mandar({ texto: "Mañana no trabajo" })).toBe("accion-equipo");
    const pregunta = c.enviados[0]!.m as Extract<MensajeSaliente, { tipo: "botones" }>;
    expect(pregunta.cuerpo).toContain("¿Cierro tu agenda de *mañana");
    expect(pregunta.botones[0]!.id).toBe(idBotonDiaLibre(manana()));
    expect(c.bloquear).not.toHaveBeenCalled();

    await c.mandar({ tipo: "boton", texto: "Sí, cerrar", botonId: pregunta.botones[0]!.id });
    expect(c.bloquear).toHaveBeenCalledOnce();
    const [, barbero, inicio, fin] = c.bloquear.mock.calls[0]! as unknown as [string, string, Date, Date];
    expect(barbero).toBe("m1");
    expect(+fin - +inicio).toBe(24 * 3_600_000);
    expect(c.diaLibre).toHaveBeenCalledWith(barberia, expect.objectContaining({ nombre: "Diego Rojas" }), expect.stringContaining("mañana"), []);
    expect(c.enviados.at(-1)!.m).toMatchObject({ texto: expect.stringContaining("Cerré tu agenda") });
  });

  it("«No» no cierra nada", async () => {
    const c = preparar();
    await c.mandar({ tipo: "boton", texto: "No", botonId: "eq-libre-no" });
    expect(c.bloquear).not.toHaveBeenCalled();
    expect(c.diaLibre).not.toHaveBeenCalled();
  });

  it("con citas: no cierra la agenda y avisa al dueño con las citas", async () => {
    const inicio = new Date(Date.now() + 26 * 3_600_000);
    const c = preparar([{ id: "r1", inicio, fin: new Date(+inicio + 1_800_000), cliente: "Juan Pérez", telefono: "+59170000009", servicio: "Corte" }]);
    await c.mandar({ texto: "hoy no vengo" });
    // Aunque el barbero toque un botón viejo de confirmar, con citas no se cierra.
    await c.mandar({ tipo: "boton", texto: "Sí, cerrar", botonId: idBotonDiaLibre(manana()) });
    expect(c.bloquear).not.toHaveBeenCalled();
    expect(c.enviados.at(-1)!.m).toMatchObject({ texto: expect.stringMatching(/Tienes 1 cita .*Juan\).*no puedo cerrar tu agenda.*avisé al admin/) });
    expect(c.diaLibre).toHaveBeenLastCalledWith(barberia, expect.anything(), expect.any(String), [expect.stringContaining("Juan")]);
  });

  it("un cliente que escribe «hoy no vengo» no pasa por aquí", async () => {
    const c = preparar();
    await c.mandar({ telefono: "+59170000055", texto: "hoy no vengo" }).catch(() => null);
    expect(c.bloquear).not.toHaveBeenCalled();
    expect(c.diaLibre).not.toHaveBeenCalled();
  });
});
