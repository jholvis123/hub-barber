import { beforeEach, describe, expect, it } from "vitest";
import { CobrarAdelanto, TAREA_VENCE_ADELANTO, type NotificadorAdelantos } from "../../../src/application/adelantos/casos/cobrar-adelanto.js";
import type { PagoAdelantoDetalle, RepositorioAdelantos } from "../../../src/application/adelantos/puertos/repositorio-adelantos.js";
import { venceQr, type CuentaCobro, type PagoAdelanto } from "../../../src/domain/adelantos/adelanto.js";
import { Dinero } from "../../../src/domain/compartido/dinero.js";
import { RangoTiempo } from "../../../src/domain/compartido/rango-tiempo.js";
import { Reserva } from "../../../src/domain/reservas/reserva.js";

const AHORA = new Date("2027-02-01T12:00:00.000Z");
const INICIO = new Date("2027-02-02T14:30:00.000Z");

class AdelantosEnMemoria implements RepositorioAdelantos {
  cuentaGuardada: CuentaCobro = {
    barberiaId: "b1", ajustes: { activo: true, porcentaje: 50, minutosPlazo: 30 },
    qr: { clave: "qr.webp", subidoEn: AHORA, venceEn: venceQr(AHORA) }, avisoVencimientoEn: null,
  };
  pagos = new Map<string, PagoAdelanto>();
  async cuenta() { return this.cuentaGuardada; }
  async guardarAjustes() {}
  async guardarQr() {}
  async marcarAvisoVencimiento(_b: string, en: Date) { this.cuentaGuardada = { ...this.cuentaGuardada, avisoVencimientoEn: en }; }
  async crearPago(p: PagoAdelanto) { this.pagos.set(p.id, { ...p }); }
  async pago(_b: string, id: string) { const p = this.pagos.get(id); return p ? this.detalle(p) : null; }
  async deReserva(_b: string, reservaId: string) { return [...this.pagos.values()].find((p) => p.reservaId === reservaId) ?? null; }
  async abiertoDelCliente() { return null; }
  async cambiar(_b: string, id: string, desde: readonly string[], cambios: Partial<PagoAdelanto>) {
    const p = this.pagos.get(id);
    if (!p || !desde.includes(p.estado)) return false;
    const { revisadoPorId: _, ...resto } = cambios as Partial<PagoAdelanto> & { revisadoPorId?: string | null };
    this.pagos.set(id, { ...p, ...resto });
    return true;
  }
  async listar() { return []; }
  async aprobadoDe() { return 0; }
  private detalle(p: PagoAdelanto): PagoAdelantoDetalle {
    return { ...p, reserva: { inicio: INICIO, estado: "PENDIENTE", servicio: "Corte", barbero: "Mateo", cliente: "Jorge", telefono: "59170000000", precioCentavos: 5000 } };
  }
}

function nuevaReserva() {
  return Reserva.crear({
    id: "r1", barberiaId: "b1", barberoId: "br1", clienteId: "c1", servicioId: "s1",
    horario: RangoTiempo.desdeDuracion(INICIO, 45), precio: Dinero.deUnidades(50),
  }, new Date("2027-02-01T11:00:00.000Z"));
}

describe("CobrarAdelanto", () => {
  let repo: AdelantosEnMemoria;
  let reserva: Reserva;
  let ahora: Date;
  let tareas: { nombre: string; datos: object; clave?: string; en?: Date }[];
  let avisos: string[];
  let caso: CobrarAdelanto;

  beforeEach(() => {
    repo = new AdelantosEnMemoria();
    reserva = nuevaReserva();
    ahora = AHORA;
    tareas = [];
    avisos = [];
    const notificador: NotificadorAdelantos = {
      comprobante: async () => { avisos.push("comprobante"); },
      aprobado: async () => { avisos.push("aprobado"); },
      rechazado: async () => { avisos.push("rechazado"); },
      vencido: async () => { avisos.push("vencido"); },
      qrPorVencer: async () => { avisos.push("qr-por-vencer"); },
    };
    caso = new CobrarAdelanto({
      adelantos: repo,
      reservas: { buscarPorId: async () => reserva, actualizar: async () => {} },
      cola: { encolar: async (nombre, datos, o) => { tareas.push({ nombre, datos, clave: o?.claveUnica, en: o?.ejecutarEn }); }, procesar: async () => {} },
      ids: { nuevo: () => "p1" },
      reloj: { ahora: () => ahora },
      notificador,
    });
  });

  const abrir = () => caso.abrir({ barberiaId: "b1", reservaId: "r1", precioCentavos: 5000, moneda: "BOB" });

  it("aparta la cita con el 50 % y programa el vencimiento", async () => {
    const pago = await abrir();
    expect(pago).toMatchObject({ montoCentavos: 2500, estado: "esperando", venceEn: new Date(+AHORA + 30 * 60_000) });
    expect(tareas).toEqual([{ nombre: TAREA_VENCE_ADELANTO, datos: { barberiaId: "b1", pagoId: "p1", rechazos: 0 }, clave: "adelanto:p1:0", en: pago!.venceEn }]);
    expect(await caso.pendiente("b1", "r1")).toBe(true);
  });

  it("no pide adelanto sin QR vigente", async () => {
    repo.cuentaGuardada = { ...repo.cuentaGuardada, qr: null };
    expect(await caso.exige("b1")).toBe(false);
    expect(await abrir()).toBeNull();
  });

  it("avisa al dueño una sola vez que el QR está por vencer", async () => {
    ahora = new Date(+AHORA + 340 * 86_400_000);
    expect(await caso.exige("b1")).toBe(true);
    expect(await caso.exige("b1")).toBe(true);
    expect(avisos).toEqual(["qr-por-vencer"]);
  });

  it("comprobante → revisión → pago recibido confirma la cita", async () => {
    await abrir();
    await caso.recibirComprobante("b1", "p1", "comprobante.webp");
    expect(repo.pagos.get("p1")?.estado).toBe("en_revision");
    const r = await caso.revisar("b1", "p1", true, "admin1");
    expect(r).toMatchObject({ resultado: "aprobado", confirmada: true });
    expect(reserva.estado).toBe("CONFIRMADA");
    expect(avisos).toEqual(["comprobante", "aprobado"]);
    expect(await caso.revisar("b1", "p1", true, "admin1")).toMatchObject({ resultado: "ya-resuelto" });
  });

  it("«No llegó» pide otra foto con un plazo nuevo y otra tarea", async () => {
    await abrir();
    await caso.recibirComprobante("b1", "p1", "c1.webp");
    ahora = new Date(+AHORA + 10 * 60_000);
    const r = await caso.revisar("b1", "p1", false, null);
    expect(r).toMatchObject({ resultado: "rechazado", confirmada: false });
    expect(repo.pagos.get("p1")).toMatchObject({ estado: "esperando", rechazos: 1, venceEn: new Date(+ahora + 30 * 60_000) });
    expect(tareas.map((t) => t.clave)).toEqual(["adelanto:p1:0", "adelanto:p1:1"]);
    expect(reserva.estado).toBe("PENDIENTE");
  });

  it("sin comprobante a tiempo libera el horario; una tarea vieja no hace nada", async () => {
    await abrir();
    await caso.recibirComprobante("b1", "p1", "c1.webp");
    await caso.revisar("b1", "p1", false, null);
    ahora = new Date(+AHORA + 31 * 60_000);
    await caso.vencer({ barberiaId: "b1", pagoId: "p1", rechazos: 0 });
    expect(reserva.estado).toBe("PENDIENTE");
    ahora = new Date(+AHORA + 61 * 60_000);
    await caso.vencer({ barberiaId: "b1", pagoId: "p1", rechazos: 1 });
    expect(repo.pagos.get("p1")?.estado).toBe("vencido");
    expect(reserva.estado).toBe("CANCELADA");
    expect(avisos.at(-1)).toBe("vencido");
  });

  it("si el comprobante ya llegó, el vencimiento no cancela", async () => {
    await abrir();
    await caso.recibirComprobante("b1", "p1", "c1.webp");
    ahora = new Date(+AHORA + 31 * 60_000);
    await caso.vencer({ barberiaId: "b1", pagoId: "p1", rechazos: 0 });
    expect(repo.pagos.get("p1")?.estado).toBe("en_revision");
    expect(reserva.estado).toBe("PENDIENTE");
  });

  it("si la cita ya se canceló, el adelanto queda cancelado", async () => {
    await abrir();
    await caso.recibirComprobante("b1", "p1", "c1.webp");
    reserva.cancelar(AHORA);
    expect(await caso.revisar("b1", "p1", true, null)).toMatchObject({ resultado: "cita-no-vigente" });
    expect(repo.pagos.get("p1")?.estado).toBe("cancelado");
  });
});
