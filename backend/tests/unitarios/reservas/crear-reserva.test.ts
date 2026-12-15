import { beforeEach, describe, expect, it } from "vitest";
import {
  ErrorConflicto,
  ErrorNoEncontrado,
  ErrorReglaNegocio,
  ErrorValidacion,
} from "../../../src/compartido/dominio/errores/error-dominio.js";
import type { Telefono } from "../../../src/compartido/dominio/objetos-valor/telefono.js";
import { AsegurarCliente } from "../../../src/modulos/clientes/aplicacion/casos-uso/asegurar-cliente.js";
import type { RepositorioClientes } from "../../../src/modulos/clientes/dominio/repositorios/repositorio-clientes.js";
import { CancelarReserva, ConfirmarReserva } from "../../../src/modulos/reservas/aplicacion/casos-uso/cambiar-estado-reserva.js";
import { CrearReserva } from "../../../src/modulos/reservas/aplicacion/casos-uso/crear-reserva.js";
import { ObtenerReserva } from "../../../src/modulos/reservas/aplicacion/casos-uso/obtener-reserva.js";
import type { ConsultasReserva, DetalleReservaLeido } from "../../../src/modulos/reservas/aplicacion/puertos/consultas-reserva.js";
import type { NotificadorReservas } from "../../../src/modulos/reservas/aplicacion/puertos/notificador-reservas.js";
import type { SolicitudHorario } from "../../../src/modulos/reservas/aplicacion/puertos/verificador-horario.js";
import type { Reserva } from "../../../src/modulos/reservas/dominio/entidades/reserva.js";
import type { RepositorioReservas } from "../../../src/modulos/reservas/dominio/repositorios/repositorio-reservas.js";
import type { AlmacenArchivos } from "../../../src/compartido/aplicacion/puertos/almacen-archivos.js";

const archivosFalsos: AlmacenArchivos = { guardar: async () => {}, eliminar: async () => {}, urlPublica: (c) => `/archivos/${c}` };

const AHORA = new Date("2026-12-14T15:00:00.000Z");
const INICIO = new Date("2026-12-15T14:30:00.000Z"); // martes 10:30 en La Paz

class ReservasEnMemoria implements RepositorioReservas, ConsultasReserva {
  guardadas = new Map<string, Reserva>();
  async guardarNuevaSiLibre(r: Reserva) {
    const choca = [...this.guardadas.values()].some(
      (o) => o.barberoId === r.barberoId && o.ocupaAgenda && o.horario.seSolapaCon(r.horario),
    );
    if (choca) throw new ErrorConflicto("ocupado");
    this.guardadas.set(r.id, r);
  }
  async buscarPorId(barberiaId: string, id: string) {
    const r = this.guardadas.get(id);
    return r && r.barberiaId === barberiaId ? r : null;
  }
  async actualizar(r: Reserva) { this.guardadas.set(r.id, r); }
  async obtenerDetalle(barberiaId: string, id: string): Promise<DetalleReservaLeido | null> {
    const r = await this.buscarPorId(barberiaId, id);
    if (!r) return null;
    return {
      id: r.id, estado: r.estado, inicio: r.horario.inicio, fin: r.horario.fin,
      precioCentavos: r.precio.centavos, notas: r.notas, moneda: "BOB", zonaHoraria: "America/La_Paz",
      barbero: { id: r.barberoId, nombre: "Mateo", fotoRetrato: null },
      servicio: { id: r.servicioId, nombre: "Corte y barba", duracionMin: 45 },
      cliente: { nombre: "Andrés" },
    };
  }
  async obtenerContacto() { return { telefono: "+59171234567", nombre: "Andrés" }; }
}

class ClientesEnMemoria implements RepositorioClientes {
  porTelefono = new Map<string, { id: string; nombre: string | null }>();
  async asegurar(_b: string, t: Telefono, nombre: string | null) {
    const existente = this.porTelefono.get(t.valor);
    if (existente) { existente.nombre ??= nombre; return existente.id; }
    const id = `c${this.porTelefono.size + 1}`;
    this.porTelefono.set(t.valor, { id, nombre });
    return id;
  }
}

let reservas: ReservasEnMemoria;
let clientes: ClientesEnMemoria;
let horarioLibre: boolean;
let solicitudes: SolicitudHorario[];
let servicioExiste: boolean;
let contador: number;
let avisos: { barberiaId: string; reservaId: string }[];
/** Avisos al equipo por cambios del cliente: "confirmada:<id>" / "cancelada:<id>". */
let avisosCliente: string[];

function armar() {
  const reloj = { ahora: () => AHORA };
  const obtenerReserva = new ObtenerReserva(reservas, archivosFalsos);
  const notificador: NotificadorReservas = {
    reservaCreada: async (e) => { avisos.push(e); },
    reservaConfirmadaPorCliente: async (e) => { avisosCliente.push(`confirmada:${e.reservaId}`); },
    reservaCanceladaPorCliente: async (e) => { avisosCliente.push(`cancelada:${e.reservaId}`); },
    reservaCanceladaPorBarberia: async () => {},
  };
  return {
    crear: new CrearReserva({
      catalogo: {
        obtenerServicio: async () =>
          servicioExiste ? { precioCentavos: 6500, duracionMin: 45, moneda: "BOB", zonaHoraria: "America/La_Paz" } : null,
      },
      verificador: { estaDisponible: async (s) => { solicitudes.push(s); return horarioLibre; } },
      asegurarCliente: new AsegurarCliente(clientes),
      reservas,
      obtenerReserva,
      notificador,
      reloj,
      ids: { nuevo: () => `r${++contador}` },
    }),
    confirmar: new ConfirmarReserva(reservas, obtenerReserva, reloj, notificador),
    cancelar: new CancelarReserva(reservas, obtenerReserva, reloj, notificador),
  };
}

const pedido = {
  barberiaId: "b1",
  barberoId: "mateo",
  servicioId: "corte-barba",
  inicio: INICIO,
  cliente: { telefono: "7123 4567", nombre: "Andrés" },
};

beforeEach(() => {
  reservas = new ReservasEnMemoria();
  clientes = new ClientesEnMemoria();
  horarioLibre = true;
  servicioExiste = true;
  avisos = [];
  avisosCliente = [];
  solicitudes = [];
  contador = 0;
});

describe("CrearReserva", () => {
  it("crea una reserva pendiente con precio y duración del servicio (no del cliente)", async () => {
    const r = await armar().crear.ejecutar(pedido);
    expect(r).toMatchObject({
      id: "r1",
      estado: "PENDIENTE",
      fecha: "2026-12-15",
      hora: "10:30",
      inicio: "2026-12-15T14:30:00.000Z",
      fin: "2026-12-15T15:15:00.000Z",
      precioCentavos: 6500,
    });
    expect(r.precioTexto).toMatch(/^Bs\s?65$/);
  });

  it("verifica el horario con la zona horaria de la barbería", async () => {
    await armar().crear.ejecutar(pedido);
    expect(solicitudes[0]).toMatchObject({ barberoId: "mateo", zonaHoraria: "America/La_Paz", inicio: INICIO });
  });

  it("registra al cliente con su teléfono normalizado y lo reutiliza en la siguiente reserva", async () => {
    const { crear } = armar();
    await crear.ejecutar(pedido);
    await crear.ejecutar({ ...pedido, inicio: new Date("2026-12-16T14:30:00.000Z"), cliente: { telefono: "+591 71234567" } });
    expect([...clientes.porTelefono.keys()]).toEqual(["+59171234567"]);
    expect([...reservas.guardadas.values()].map((r) => r.clienteId)).toEqual(["c1", "c1"]);
  });

  it("rechaza con CONFLICTO si el horario no está disponible, sin registrar al cliente", async () => {
    horarioLibre = false;
    await expect(armar().crear.ejecutar(pedido)).rejects.toBeInstanceOf(ErrorConflicto);
    expect(clientes.porTelefono.size).toBe(0);
    expect(reservas.guardadas.size).toBe(0);
  });

  it("rechaza con CONFLICTO si otro cliente se adelantó al guardar", async () => {
    const { crear } = armar();
    await crear.ejecutar(pedido);
    await expect(crear.ejecutar({ ...pedido, cliente: { telefono: "76543210" } })).rejects.toBeInstanceOf(ErrorConflicto);
  });

  it("rechaza si el servicio no existe en la barbería", async () => {
    servicioExiste = false;
    await expect(armar().crear.ejecutar(pedido)).rejects.toBeInstanceOf(ErrorNoEncontrado);
  });

  it("rechaza un teléfono inválido", async () => {
    await expect(armar().crear.ejecutar({ ...pedido, cliente: { telefono: "123" } })).rejects.toBeInstanceOf(
      ErrorValidacion,
    );
  });
});

describe("ConfirmarReserva / CancelarReserva", () => {
  it("confirma y luego cancela, liberando el horario para otra persona", async () => {
    const { crear, confirmar, cancelar } = armar();
    const { id } = await crear.ejecutar(pedido);

    expect((await confirmar.ejecutar("b1", id)).estado).toBe("CONFIRMADA");
    expect((await cancelar.ejecutar("b1", id)).estado).toBe("CANCELADA");

    const otra = await crear.ejecutar({ ...pedido, cliente: { telefono: "76543210" } });
    expect(otra.estado).toBe("PENDIENTE");
  });

  it("no encuentra reservas de otra barbería", async () => {
    const { crear, confirmar } = armar();
    const { id } = await crear.ejecutar(pedido);
    await expect(confirmar.ejecutar("otra-barberia", id)).rejects.toBeInstanceOf(ErrorNoEncontrado);
  });

  it("avisa al equipo cuando el cliente confirma o cancela, una sola vez aunque toque dos veces", async () => {
    const { crear, confirmar, cancelar } = armar();
    const { id } = await crear.ejecutar(pedido);
    await confirmar.ejecutar("b1", id);
    await confirmar.ejecutar("b1", id);
    await cancelar.ejecutar("b1", id);
    await cancelar.ejecutar("b1", id);
    expect(avisosCliente).toEqual([`confirmada:${id}`, `cancelada:${id}`]);
  });

  it("no confirma una reserva cancelada", async () => {
    const { crear, confirmar, cancelar } = armar();
    const { id } = await crear.ejecutar(pedido);
    await cancelar.ejecutar("b1", id);
    await expect(confirmar.ejecutar("b1", id)).rejects.toBeInstanceOf(ErrorReglaNegocio);
  });

  it("avisa que se creó la reserva (para enviar la tarjeta por WhatsApp)", async () => {
    const { crear } = armar();
    const r = await crear.ejecutar(pedido);
    expect(avisos).toEqual([{ barberiaId: "b1", reservaId: r.id }]);
  });

  it("no avisa nada si la reserva no se pudo guardar", async () => {
    horarioLibre = false;
    await expect(armar().crear.ejecutar(pedido)).rejects.toBeInstanceOf(ErrorConflicto);
    expect(avisos).toEqual([]);
  });
});
