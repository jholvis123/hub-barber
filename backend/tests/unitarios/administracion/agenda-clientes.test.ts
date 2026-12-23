import { describe, expect, it } from "vitest";
import { ErrorReglaNegocio, ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";
import { Dinero } from "../../../src/domain/compartido/dinero.js";
import { RangoTiempo } from "../../../src/domain/compartido/rango-tiempo.js";
import { resumir } from "../../../src/application/clientes/casos/administrar-clientes.js";
import { AdministrarAgenda } from "../../../src/application/reservas/casos/administrar-agenda.js";
import type { CitaAgendaLeida } from "../../../src/application/reservas/puertos/consultas-agenda.js";
import { Reserva } from "../../../src/domain/reservas/reserva.js";
import type { EstadoReserva } from "../../../src/domain/reservas/estado-reserva.js";

const AHORA = new Date("2026-12-14T15:00:00Z");
const actor = { administradorId: "a1", ip: null };

function cita(id: string, estado: EstadoReserva, precioCentavos = 5000): CitaAgendaLeida {
  return {
    id,
    inicio: new Date("2026-12-14T13:00:00Z"),
    fin: new Date("2026-12-14T13:30:00Z"),
    estado,
    precioCentavos,
    notas: null,
    llegada: null,
    llegadaEn: null,
    creadoEn: new Date("2026-12-10T00:00:00Z"),
    barbero: { id: "b", nombre: "Mateo" },
    servicio: { id: "s", nombre: "Corte" },
    cliente: { id: "c", nombre: "Ana", telefono: "+59170000000" },
    cobro: null,
    adelanto: null,
  };
}

function reservaEn(inicio: string) {
  return Reserva.reconstruir({
    id: "r1",
    barberiaId: "b1",
    barberoId: "b",
    clienteId: "c",
    servicioId: "s",
    horario: RangoTiempo.desdeDuracion(new Date(inicio), 30),
    precio: Dinero.deCentavos(5000, "BOB"),
    estado: "PENDIENTE",
    notas: null,
    confirmadaEn: null,
    canceladaEn: null,
  });
}

function agenda(citas: CitaAgendaLeida[] = [], reserva: Reserva | null = null) {
  const eventos: string[] = [];
  const guardadas: string[] = [];
  const avisados: string[] = [];
  const casos = new AdministrarAgenda({
    consultas: { listar: async () => citas, barberia: async () => ({ moneda: "BOB", zonaHoraria: "America/La_Paz" }) },
    reservas: {
      buscarPorId: async () => reserva,
      actualizar: async (r) => void guardadas.push(r.estado),
      guardarNuevaSiLibre: async () => {},
    },
    auditoria: { registrar: async (_a, e) => void eventos.push(e.accion) },
    notificador: { reservaCanceladaPorBarberia: async (e) => void avisados.push(e.reservaId), reservaConfirmada: async () => {} },
    reloj: { ahora: () => AHORA },
  });
  return { casos, eventos, guardadas, avisados };
}

describe("agenda del panel", () => {
  it("resume el día: vigentes, resultados e ingreso sin faltas ni cancelaciones", async () => {
    const { casos } = agenda([cita("1", "PENDIENTE"), cita("2", "COMPLETADA", 4550), cita("3", "NO_ASISTIO"), cita("4", "CANCELADA")]);
    const r = await casos.listar("b1", { desde: new Date("2026-12-14T04:00:00Z"), hasta: new Date("2026-12-15T04:00:00Z") });
    expect(r.resumen).toMatchObject({ total: 4, vigentes: 1, completadas: 1, noAsistio: 1, canceladas: 1, ingresoEstimadoCentavos: 9550 });
    // El formateador usa espacio no separable entre "Bs" y el monto.
    expect(r.resumen.ingresoEstimadoTexto).toMatch(/^Bs\s95,50$/);
    expect(r.citas[0]!.precioTexto).toMatch(/^Bs\s50$/);
  });

  it("rechaza rangos al revés o de más de un mes", async () => {
    const { casos } = agenda();
    await expect(casos.listar("b1", { desde: AHORA, hasta: AHORA })).rejects.toThrow(ErrorValidacion);
    await expect(casos.listar("b1", { desde: AHORA, hasta: new Date("2027-02-01") })).rejects.toThrow(/31 días/);
  });

  it("marca asistencia de una cita que ya empezó, aunque el cliente no la confirmó, y lo audita", async () => {
    const { casos, eventos, guardadas } = agenda([], reservaEn("2026-12-14T14:00:00Z"));
    expect(await casos.cambiarEstado(actor, "b1", "r1", "completar")).toEqual({ id: "r1", estado: "COMPLETADA" });
    expect(guardadas).toEqual(["COMPLETADA"]);
    expect(eventos).toEqual(["reserva.completar"]);
  });

  it("al cancelar una cita futura pide avisarle al cliente; las demás acciones no avisan", async () => {
    const cancelar = agenda([], reservaEn("2026-12-15T14:00:00Z"));
    expect(await cancelar.casos.cambiarEstado(actor, "b1", "r1", "cancelar")).toEqual({ id: "r1", estado: "CANCELADA" });
    expect(cancelar.avisados).toEqual(["r1"]);
    const confirmar = agenda([], reservaEn("2026-12-15T14:00:00Z"));
    await confirmar.casos.cambiarEstado(actor, "b1", "r1", "confirmar");
    expect(confirmar.avisados).toEqual([]);
  });

  it("el barbero o el dueño cancela desde WhatsApp: se audita sin usuario del panel y se avisa al cliente", async () => {
    const { casos, eventos, avisados } = agenda([], reservaEn("2026-12-15T14:00:00Z"));
    expect(await casos.cambiarDesdeWhatsapp("b1", "r1", "cancelar", { rol: "barbero" })).toEqual({ id: "r1", estado: "CANCELADA" });
    expect(eventos).toEqual(["reserva.cancelar"]);
    expect(avisados).toEqual(["r1"]);
  });

  it("no cancela una cita que ya empezó ni marca asistencia de una futura", async () => {
    await expect(agenda([], reservaEn("2026-12-14T14:00:00Z")).casos.cambiarEstado(actor, "b1", "r1", "cancelar")).rejects.toThrow(ErrorReglaNegocio);
    await expect(agenda([], reservaEn("2026-12-15T14:00:00Z")).casos.cambiarEstado(actor, "b1", "r1", "no-asistio")).rejects.toThrow(/todavía no empezó/);
  });
});

describe("resumen de cliente", () => {
  it("cuenta resultados y encuentra la última y la próxima cita", () => {
    const c = (inicio: string, estado: string) => ({ id: inicio, inicio: new Date(inicio), estado, precioCentavos: 1, barbero: "M", servicio: "C" });
    const r = resumir(
      {
        id: "c",
        nombre: "Ana",
        telefono: "+591",
        creadoEn: new Date(0),
        citas: [
          c("2026-12-20T13:00:00Z", "CONFIRMADA"),
          c("2026-12-18T13:00:00Z", "PENDIENTE"),
          c("2026-12-01T13:00:00Z", "COMPLETADA"),
          c("2026-11-01T13:00:00Z", "NO_ASISTIO"),
          c("2026-10-01T13:00:00Z", "CANCELADA"),
        ],
      },
      AHORA,
    );
    expect(r.citas).toEqual({ total: 5, completadas: 1, noAsistio: 1, canceladas: 1, proximas: 2 });
    expect(r.proximaCita).toBe("2026-12-18T13:00:00.000Z");
    expect(r.ultimaCita).toBe("2026-12-20T13:00:00.000Z");
  });
});
