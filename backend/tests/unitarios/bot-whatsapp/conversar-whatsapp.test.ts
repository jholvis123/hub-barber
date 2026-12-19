import { describe, expect, it, vi } from "vitest";
import { ConversarWhatsapp } from "../../../src/application/bot-whatsapp/casos/conversar-whatsapp.js";
import { AJUSTES_WHATSAPP } from "../../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import type { EstadoConversacion } from "../../../src/application/bot-whatsapp/puertos/conversaciones-whatsapp.js";
import type { BarberiaPublicaDto } from "../../../src/application/barberias/dto/barberia-publica.dto.js";
import type { ReservaDto } from "../../../src/application/reservas/dto/reserva.dto.js";
import { ErrorConflicto } from "../../../src/domain/compartido/error-dominio.js";

const telefono = "+12025550101";
const fecha = "2027-01-03";
const inicio = `${fecha}T14:00:00.000Z`;
const barberia: BarberiaPublicaDto = {
  id: "b1", slug: "demo", nombre: "Barbería de prueba", direccion: null, ubicacion: null, fotoEntradaUrl: null,
  whatsappNumero: null, zonaHoraria: "America/La_Paz", moneda: "BOB", tema: { id: "base", marca: {} },
  pasosReserva: [], estiloServicios: "desplegable", estiloBarberos: "clasico",
  servicios: [{ id: "s1", nombre: "Corte", descripcion: null, precioCentavos: 4000, precioTexto: "Bs 40", duracionMin: 30, media: null }],
  barberos: [{ id: "m1", nombre: "Barbero", especialidad: null, fotoUrl: null, fotoCuerpoUrl: null, servicioIds: ["s1"] }],
};
const reserva: ReservaDto = {
  id: "r1", estado: "PENDIENTE", fecha, hora: "10:00", inicio, fin: `${fecha}T14:30:00.000Z`,
  precioCentavos: 4000, precioTexto: "Bs 40", notas: null, barbero: { id: "m1", nombre: "Barbero", fotoUrl: null },
  servicio: { id: "s1", nombre: "Corte", duracionMin: 30 }, cliente: { nombre: "Prueba" },
};

function preparar() {
  const estados = new Map<string, EstadoConversacion>();
  const crear = vi.fn().mockResolvedValue(reserva);
  const confirmar = vi.fn().mockResolvedValue(undefined);
  const cancelar = vi.fn().mockResolvedValue(undefined);
  const obtener = vi.fn().mockResolvedValue({ id: reserva.id, telefono });
  const listar = vi.fn().mockResolvedValue([{ id: reserva.id, inicio: new Date(inicio), servicio: reserva.servicio, barbero: reserva.barbero }]);
  const disponibilidad = vi.fn().mockResolvedValue({
    fecha, zonaHoraria: barberia.zonaHoraria, horarios: [{ inicio, fin: reserva.fin, hora: "10:00", disponible: true }],
  });
  const ajustes = { ...AJUSTES_WHATSAPP, chatbot: true, funciones: { ...AJUSTES_WHATSAPP.funciones } };
  const bot = new ConversarWhatsapp({
    conversaciones: {
      async procesar(clave, _ahora, decidir) {
        const llave = JSON.stringify(clave);
        const respuesta = await decidir(estados.get(llave) ?? { paso: "menu" });
        estados.set(llave, respuesta.estado);
        return respuesta;
      },
    },
    catalogo: { ejecutar: async (slug) => ({ ...barberia, id: slug === "otra" ? "b2" : "b1" }) },
    disponibilidad: { ejecutar: disponibilidad }, crear: { ejecutar: crear },
    reservas: { obtener, confirmar, cancelar }, listar, reloj: { ahora: () => new Date("2027-01-01T12:00:00Z") },
  });
  const enviar = (texto: string, barberiaId = "b1", interlocutor = telefono) => bot.ejecutar({
    texto, barberiaId, slug: barberiaId === "b2" ? "otra" : "demo",
    interlocutor, telefono, canal: "meta:prueba", nombre: "Prueba", ajustes,
  });
  async function elegirCita() {
    for (const comando of ["reservar", "1", "1", fecha, "1"]) await enviar(comando);
  }
  return { enviar, elegirCita, disponibilidad, crear, confirmar, cancelar, obtener, listar, ajustes };
}

describe("conversación de WhatsApp", () => {
  it("muestra catálogo real, conserva la selección y crea solo tras la confirmación explícita", async () => {
    const c = preparar();
    expect((await c.enviar("servicios")).texto).toContain("Corte — Bs 40 · 30 min");
    await c.elegirCita();
    expect(c.disponibilidad).toHaveBeenCalledWith({ barberiaId: "b1", barberoId: "m1", servicioId: "s1", fecha });
    expect(c.crear).not.toHaveBeenCalled();
    expect((await c.enviar("confirmar")).texto).toContain("Cita registrada");
    expect(c.crear).toHaveBeenCalledExactlyOnceWith({
      barberiaId: "b1", barberoId: "m1", servicioId: "s1", inicio: new Date(inicio), cliente: { telefono, nombre: "Prueba" },
    });
    await c.enviar("confirmar cita");
    expect(c.confirmar).toHaveBeenCalledExactlyOnceWith("b1", "r1");
    await c.enviar("confirmar");
    expect(c.crear).toHaveBeenCalledTimes(1);
  });

  it("ofrece un horario distinto si otro cliente ocupó el seleccionado", async () => {
    const c = preparar();
    await c.elegirCita();
    c.crear.mockRejectedValueOnce(new ErrorConflicto("ocupado"));
    c.disponibilidad.mockResolvedValueOnce({ horarios: [{ inicio: reserva.fin, hora: "10:30", disponible: true }] });
    expect((await c.enviar("confirmar")).texto).toContain("10:30");
    expect(c.disponibilidad).toHaveBeenCalledTimes(2);
  });

  it("aísla el paso pendiente por negocio e interlocutor", async () => {
    const c = preparar();
    await c.elegirCita();
    await c.enviar("confirmar", "b2");
    await c.enviar("confirmar", "b1", "otro");
    expect(c.crear).not.toHaveBeenCalled();
    await c.enviar("confirmar");
    expect(c.crear).toHaveBeenCalledTimes(1);
  });

  it("comprueba la titularidad nuevamente al cancelar", async () => {
    const c = preparar();
    await c.enviar("cancelar");
    expect(c.listar).toHaveBeenCalledWith("b1", telefono, expect.any(Date));
    await c.enviar("1");
    c.obtener.mockResolvedValueOnce({ id: "r1", telefono: "+12025550102" });
    expect((await c.enviar("confirmar")).texto).toContain("No encontramos");
    expect(c.cancelar).not.toHaveBeenCalled();
    await c.enviar("cancelar");
    await c.enviar("1");
    expect((await c.enviar("confirmar")).texto).toContain("Cita cancelada");
    expect(c.cancelar).toHaveBeenCalledExactlyOnceWith("b1", "r1");
  });

  it("respeta las preferencias, incluso si se desactiva la reserva después de elegir hora", async () => {
    const c = preparar();
    c.ajustes.bienvenida = "Bienvenida propia";
    await c.elegirCita();
    c.ajustes.funciones.reservas = false;
    expect((await c.enviar("confirmar")).texto).toContain("Bienvenida propia");
    expect(c.crear).not.toHaveBeenCalled();
    expect((await c.enviar("web")).abrirWeb).toBe(true);
  });
});
