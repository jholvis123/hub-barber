import { describe, expect, it, vi } from "vitest";
import { ReubicarCitas, TAREA_VENCE_REUBICACION, type DependenciasReubicar } from "../../../src/application/bot-whatsapp/casos/reubicar-citas.js";
import type { MensajeSaliente } from "../../../src/application/bot-whatsapp/mensajes/mensaje-saliente.js";
import { AJUSTES_WHATSAPP } from "../../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import type { BarberiaMensajeria } from "../../../src/application/bot-whatsapp/puertos/directorio-barberias.js";
import type { PropuestaReubicacion } from "../../../src/application/bot-whatsapp/puertos/propuestas-reubicacion.js";
import type { ReservaParaAviso } from "../../../src/application/bot-whatsapp/puertos/reservas-cliente.js";
import { ErrorConflicto } from "../../../src/domain/compartido/error-dominio.js";
import { elegirReemplazo, idBotonReubicacion, leerBotonReubicacion } from "../../../src/domain/reservas/reubicacion.js";
import { idBotonReubicar, leerBotonReubicar, leerPedidoEquipo } from "../../../src/domain/guion-bot/bloqueo-chat.js";
import { normalizarFrase } from "../../../src/domain/guion-bot/guion.js";
import { diaSemana } from "../../../src/domain/compartido/zona-horaria.js";

const DIEGO = "00000000-0000-4000-8000-000000000001";
const ALE = "00000000-0000-4000-8000-000000000002";
const MATEO = "00000000-0000-4000-8000-000000000003";
const RESERVA = "00000000-0000-4000-8000-0000000000aa";
const DUENO = "+59170000009";
const CLIENTE = "+59171111111";
// Martes 22 de diciembre de 2026, 08:00 en La Paz (UTC-4).
const AHORA = new Date("2026-12-22T12:00:00Z");
const CITA = new Date("2026-12-23T14:00:00Z"); // mañana 10:00

const barberia: BarberiaMensajeria = {
  id: "b1", slug: "demo", nombre: "Barbería Demo", direccion: null, zonaHoraria: "America/La_Paz",
  phoneNumberId: "100000000000001", temaId: "base", colorPrimario: "#1a1a1a", fotoEntrada: null,
  ajustesWhatsapp: { ...AJUSTES_WHATSAPP, chatbot: true },
};
const diego = { id: DIEGO, nombre: "Diego Rojas", telefono: "+59170000001" };

function preparar({ enVentana = true, aleLibre = true, mateoLibre = true } = {}) {
  const propuestas = new Map<string, PropuestaReubicacion>();
  const enviados: { para: string; m: MensajeSaliente }[] = [];
  const avisos: { para: string; m: MensajeSaliente }[] = [];
  let reserva: ReservaParaAviso = { id: RESERVA, estado: "CONFIRMADA", inicio: CITA, telefono: CLIENTE, nombreCliente: "Juan Pérez",
    servicio: "Corte", servicioId: "s1", barberoId: DIEGO, barbero: "Diego Rojas", precioTexto: "Bs 50" };
  const d: DependenciasReubicar = {
    agenda: {
      citas: async (_b, barberoId) => barberoId === DIEGO
        ? [{ id: RESERVA, inicio: CITA, fin: new Date(+CITA + 30 * 60_000), cliente: "Juan Pérez", telefono: CLIENTE, servicio: "Corte", servicioId: "s1" }]
        : barberoId === ALE ? [1, 2, 3].map((n) => ({ id: `a${n}`, inicio: AHORA, fin: AHORA, cliente: null, telefono: "", servicio: "Corte", servicioId: "s1" })) : [],
      barberosActivos: async () => [
        { id: DIEGO, nombre: "Diego Rojas", telefono: diego.telefono, servicioIds: ["s1"] },
        { id: ALE, nombre: "Ale Vargas", telefono: "+59170000002", servicioIds: ["s1"] },
        { id: MATEO, nombre: "Mateo Cruz", telefono: "+59170000003", servicioIds: ["s1", "s2"] },
      ],
    },
    propuestas: {
      crear: async (p) => {
        if ([...propuestas.values()].some((x) => x.reservaId === p.reservaId && ["enviada", "no_enviada", "sin_respuesta"].includes(x.estado))) return null;
        const id = `00000000-0000-4000-8000-00000000000${propuestas.size + 1}`;
        propuestas.set(id, { ...p, id });
        return propuestas.get(id)!;
      },
      obtener: async (_b, id) => propuestas.get(id) ?? null,
      avanzar: async (_b, id, de, a) => {
        const p = propuestas.get(id);
        if (p?.estado !== de) return false;
        p.estado = a;
        return true;
      },
    },
    libre: async (_b, barberoId) => barberoId === ALE ? aleLibre : barberoId === MATEO ? mateoLibre : false,
    huecos: async () => [{ barberoId: MATEO, nombre: "Mateo Cruz", inicio: new Date("2026-12-23T16:00:00Z") }],
    reasignar: vi.fn(async (datos) => { reserva = { ...reserva, barberoId: datos.barberoId, inicio: datos.inicio }; }),
    reservas: { obtener: async () => reserva, cancelar: vi.fn(async () => { reserva = { ...reserva, estado: "CANCELADA" }; }) },
    bloquear: vi.fn(async () => {}),
    enlaceReserva: async () => "https://reservas.example.invalid/demo?t=x",
    registro: { ultimoEntrante: async () => enVentana ? new Date(+AHORA - 3_600_000) : null },
    enviador: { enviar: async (_b: unknown, para: string, m: MensajeSaliente) => { enviados.push({ para, m }); return true; } } as never,
    directorio: { telefonoDueno: async () => DUENO, contactosEquipo: async (_b, id) => id === MATEO ? [{ rol: "barbero", telefono: "+59170000003", nombre: "Mateo Cruz" }] as never : [] },
    avisos: { aEquipo: async (_b, para, m) => { avisos.push({ para, m }); return true; } },
    cola: { encolar: vi.fn(async () => {}), procesar: async () => {} },
    reloj: { ahora: () => AHORA },
  };
  return { caso: new ReubicarCitas(d), d, propuestas, enviados, avisos, reserva: () => reserva };
}

const botones = (m: MensajeSaliente) => m.tipo === "botones" ? m.botones : [];
const texto = (m: MensajeSaliente) => m.tipo === "texto" ? m.texto : "cuerpo" in m ? m.cuerpo : "";

describe("reubicación: elegir y leer", () => {
  it("recomienda al libre que hace el servicio y tiene menos citas", () => {
    const c = (id: string, libre: boolean, citasDelDia: number, servicioIds = ["s1"]) => ({ id, nombre: id, servicioIds, libre, citasDelDia });
    expect(elegirReemplazo("s1", [c("a", true, 3), c("b", true, 1), c("c", false, 0), c("d", true, 0, ["s2"])])?.id).toBe("b");
    expect(elegirReemplazo("s1", [c("c", false, 0)])).toBeNull();
  });

  it("los botones llevan la propuesta y no aceptan ids ajenos", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(leerBotonReubicacion(idBotonReubicacion.si(id))).toEqual({ tipo: "si", propuestaId: id });
    expect(leerBotonReubicacion(idBotonReubicacion.cancelar(id))).toEqual({ tipo: "cancelar", propuestaId: id });
    const hora = new Date("2026-12-23T16:00:00Z");
    expect(leerBotonReubicacion(idBotonReubicacion.hora(id, MATEO, hora))).toEqual({ tipo: "hora", propuestaId: id, barberoId: MATEO, inicio: hora });
    expect(idBotonReubicacion.hora(id, MATEO, hora).length).toBeLessThanOrEqual(200);
    expect(leerBotonReubicacion("rb:si:nada")).toBeNull();
    expect(leerBotonReubicar(idBotonReubicar("2026-12-23", "salud"))).toEqual({ fecha: "2026-12-23", motivo: "salud" });
    expect(leerBotonReubicar(idBotonReubicar("2026-12-23"))).toEqual({ fecha: "2026-12-23", motivo: null });
  });

  it("el equipo pregunta por un barbero y por horas libres", () => {
    const equipo = [{ id: ALE, nombre: "Ale Vargas" }, { id: MATEO, nombre: "Mateo Cruz" }];
    const pedido = (t: string) => leerPedidoEquipo(normalizarFrase(t), "2026-12-22", diaSemana("2026-12-22"), equipo);
    expect(pedido("cuántas citas tiene Mateo mañana")).toEqual({ tipo: "citas", fecha: "2026-12-23", barberoId: MATEO });
    expect(pedido("qué horas libres tiene Ale hoy")).toMatchObject({ tipo: "libres", fecha: "2026-12-22", barberoId: ALE });
  });
});

describe("el barbero no viene y tiene citas", () => {
  it("al cliente le propone el barbero libre con menos citas, con botones, y cierra el día", async () => {
    const t = preparar();
    const r = await t.caso.proponer(barberia, diego, "2026-12-23", "salud");
    expect(r).toMatchObject({ enviadas: 1, porLlamar: 0 });
    const [envio] = t.enviados;
    expect(envio!.para).toBe(CLIENTE);
    expect(texto(envio!.m)).toContain("*Diego* no podrá atenderte en tu cita del *miércoles 23 a las 10:00* por motivos de salud");
    expect(texto(envio!.m)).toContain("Te recomendamos a *Mateo*");
    expect(botones(envio!.m).map((b) => b.titulo)).toEqual(["Sí, con Mateo", "Otra hora", "Cancelar"]);
    expect(t.d.bloquear).toHaveBeenCalledOnce();
    // Si no responde, el dueño recibe un aviso 3 h antes de la cita.
    expect(t.d.cola.encolar).toHaveBeenCalledWith(TAREA_VENCE_REUBICACION, expect.anything(),
      expect.objectContaining({ ejecutarEn: new Date(+CITA - 3 * 3_600_000) }));
    expect(t.avisos[0]!.para).toBe(DUENO);
    expect(texto(t.avisos[0]!.m)).toContain("Diego Rojas no atenderá mañana (miércoles 23)*");
    expect(r.texto).toContain("le propuse a *Mateo*");
  });

  it("sin motivo no se dice ninguno, y tocar dos veces no le escribe dos veces al cliente", async () => {
    const t = preparar();
    await t.caso.proponer(barberia, diego, "2026-12-23", "ninguno");
    expect(texto(t.enviados[0]!.m)).toMatch(/a las 10:00\*\. Disculpa/);
    const otra = await t.caso.proponer(barberia, diego, "2026-12-23", "ninguno");
    expect(t.enviados).toHaveLength(1);
    expect(otra.texto).toContain("ya tenía una propuesta en curso");
  });

  it("con el barbero que aceptó las citas: se le propone a él aunque tenga más citas, y no se vuelve a cerrar el día", async () => {
    const t = preparar();
    await t.caso.proponer(barberia, diego, "2026-12-23", "personales", { preferidoId: ALE, diaCerrado: true });
    expect(texto(t.enviados[0]!.m)).toContain("Te recomendamos a *Ale*");
    expect(t.d.bloquear).not.toHaveBeenCalled();
  });

  it("si el que aceptó está ocupado a esa hora, se elige otro como siempre", async () => {
    const t = preparar({ aleLibre: false });
    await t.caso.proponer(barberia, diego, "2026-12-23", "personales", { preferidoId: ALE, diaCerrado: true });
    expect(texto(t.enviados[0]!.m)).toContain("Te recomendamos a *Mateo*");
  });

  it("fuera de las 24 h no le escribe: el dueño lo llama", async () => {
    const t = preparar({ enVentana: false });
    const r = await t.caso.proponer(barberia, diego, "2026-12-23", "personales");
    expect(t.enviados).toHaveLength(0);
    expect(r.porLlamar).toBe(1);
    expect(texto(t.avisos[0]!.m)).toContain(`Juan (${CLIENTE}): no escribió en 24 h`);
  });

  it("si nadie está libre a esa hora, ofrece otras horas", async () => {
    const t = preparar({ aleLibre: false, mateoLibre: false });
    await t.caso.proponer(barberia, diego, "2026-12-23", "personales");
    expect(botones(t.enviados[0]!.m).map((b) => b.titulo)).toEqual(["Ver otras horas", "Cancelar"]);
  });
});

describe("el cliente responde", () => {
  async function conPropuesta(opciones?: Parameters<typeof preparar>[0]) {
    const t = preparar(opciones);
    await t.caso.proponer(barberia, diego, "2026-12-23", "personales");
    return { ...t, id: [...t.propuestas.keys()][0]! };
  }

  it("«Sí» pasa la cita al barbero propuesto a la misma hora y avisa al nuevo barbero", async () => {
    const t = await conPropuesta();
    const r = await t.caso.responder(barberia, CLIENTE, { tipo: "si", propuestaId: t.id });
    expect(t.d.reasignar).toHaveBeenCalledWith({ barberiaId: "b1", reservaId: RESERVA, anterior: { barberoId: DIEGO, inicio: CITA }, barberoId: MATEO, inicio: CITA });
    expect(texto(r)).toContain("Tu cita queda con *Mateo* el *miércoles 23 a las 10:00*");
    expect(t.propuestas.get(t.id)!.estado).toBe("aceptada");
    expect(t.avisos.some((a) => a.para === "+59170000003" && texto(a.m).includes("Nueva cita para ti"))).toBe(true);
    // Un segundo toque no vuelve a mover nada.
    const otra = await t.caso.responder(barberia, CLIENTE, { tipo: "si", propuestaId: t.id });
    expect(texto(otra)).toContain("ya quedó resuelto");
    expect(t.d.reasignar).toHaveBeenCalledOnce();
  });

  it("solo el cliente de la cita puede responder", async () => {
    const t = await conPropuesta();
    const r = await t.caso.responder(barberia, "+59179999999", { tipo: "si", propuestaId: t.id });
    expect(texto(r)).toContain("No encontré ese cambio");
    expect(t.d.reasignar).not.toHaveBeenCalled();
  });

  it("«Otra hora» muestra horas libres para elegir tocando, y elegir una mueve la cita", async () => {
    const t = await conPropuesta();
    const lista = await t.caso.responder(barberia, CLIENTE, { tipo: "otra", propuestaId: t.id });
    expect(lista.tipo).toBe("lista");
    const fila = lista.tipo === "lista" ? lista.secciones[0]!.filas[0]! : null;
    expect(fila).toMatchObject({ titulo: "miércoles 23 · 12:00", descripcion: "Con Mateo" });
    const r = await t.caso.responder(barberia, CLIENTE, leerBotonReubicacion(fila!.id)!);
    expect(t.d.reasignar).toHaveBeenCalledWith(expect.objectContaining({ barberoId: MATEO, inicio: new Date("2026-12-23T16:00:00Z") }));
    expect(texto(r)).toContain("12:00");
    expect(t.propuestas.get(t.id)!.estado).toBe("otra_hora");
  });

  it("si el hueco se ocupó, no mueve nada y ofrece otras horas", async () => {
    const t = await conPropuesta();
    vi.mocked(t.d.reasignar).mockRejectedValueOnce(new ErrorConflicto("ocupado"));
    const r = await t.caso.responder(barberia, CLIENTE, { tipo: "si", propuestaId: t.id });
    expect(texto(r)).toMatch(/^Ese horario se acaba de ocupar\./);
    expect(t.propuestas.get(t.id)!.estado).toBe("enviada");
  });

  it("«Cancelar» cancela la cita y deja el enlace para reservar otra", async () => {
    const t = await conPropuesta();
    const r = await t.caso.responder(barberia, CLIENTE, { tipo: "cancelar", propuestaId: t.id });
    expect(t.d.reservas.cancelar).toHaveBeenCalledWith("b1", RESERVA);
    expect(r).toMatchObject({ tipo: "enlace", textoBoton: "Reservar otra hora" });
    expect(t.propuestas.get(t.id)!.estado).toBe("cancelada");
  });

  it("si la cita cambió desde la propuesta, no la toca", async () => {
    const t = await conPropuesta();
    await t.d.reasignar({ barberiaId: "b1", reservaId: RESERVA, anterior: { barberoId: DIEGO, inicio: CITA }, barberoId: ALE, inicio: CITA });
    vi.mocked(t.d.reasignar).mockClear();
    const r = await t.caso.responder(barberia, CLIENTE, { tipo: "si", propuestaId: t.id });
    expect(texto(r)).toContain("Tu cita ya cambió");
    expect(t.d.reasignar).not.toHaveBeenCalled();
  });

  it("sin respuesta: avisa al dueño con el nombre y el teléfono; la cita no se mueve sola", async () => {
    const t = await conPropuesta();
    expect(await t.caso.vencer({ barberiaId: "b1", propuestaId: t.id }, barberia)).toBe(true);
    const aviso = t.avisos.at(-1)!;
    expect(aviso.para).toBe(DUENO);
    expect(texto(aviso.m)).toContain(`*Juan Pérez (${CLIENTE}) no respondió*`);
    expect(t.reserva().barberoId).toBe(DIEGO);
    // Aún puede responder después.
    const r = await t.caso.responder(barberia, CLIENTE, { tipo: "si", propuestaId: t.id });
    expect(texto(r)).toContain("Tu cita queda con *Mateo*");
    expect(await t.caso.vencer({ barberiaId: "b1", propuestaId: t.id }, barberia)).toBe(false);
  });
});
