import { describe, expect, it } from "vitest";
import { idBoton, interpretarMensaje } from "../../../src/application/bot-whatsapp/mensajes/interpretar-mensaje.js";
import { dentroDeVentana } from "../../../src/application/bot-whatsapp/mensajes/ventana-conversacion.js";
import { fechaParaMensaje } from "../../../src/application/bot-whatsapp/mensajes/aviso-reserva.js";
import { confirmacionReserva, parametrosPlantilla } from "../../../src/application/bot-whatsapp/mensajes/textos.js";

const ID = "3f2b8c1e-9a4d-4e6f-b1c2-0d9e8f7a6b5c";

describe("interpretar mensajes", () => {
  it("los botones de la tarjeta confirman o cancelan esa reserva", () => {
    expect(interpretarMensaje({ tipo: "boton", botonId: idBoton("confirmar", ID) })).toEqual({ tipo: "confirmar", reservaId: ID });
    expect(interpretarMensaje({ tipo: "boton", botonId: `CANCELAR:${ID.toUpperCase()}` })).toEqual({ tipo: "cancelar", reservaId: ID });
  });

  it("cualquier otro mensaje o botón desconocido se responde con el enlace para reservar", () => {
    expect(interpretarMensaje({ tipo: "texto", botonId: null })).toEqual({ tipo: "reservar" });
    expect(interpretarMensaje({ tipo: "boton", botonId: "confirmar:no-es-un-id" })).toEqual({ tipo: "reservar" });
    expect(interpretarMensaje({ tipo: "boton", botonId: `borrar:${ID}` })).toEqual({ tipo: "reservar" });
    expect(interpretarMensaje({ tipo: "texto", botonId: `cancelar:${ID}` })).toEqual({ tipo: "reservar" });
  });
});

describe("ventana de 24 h de WhatsApp", () => {
  const ahora = new Date("2026-12-15T12:00:00Z");
  it("dentro de las 24 h se puede escribir libremente", () => {
    expect(dentroDeVentana(new Date("2026-12-15T08:00:00Z"), ahora)).toBe(true);
  });
  it("pasadas las 24 h (o casi, con margen) ya no", () => {
    expect(dentroDeVentana(new Date("2026-12-14T11:00:00Z"), ahora)).toBe(false);
    expect(dentroDeVentana(new Date("2026-12-14T12:02:00Z"), ahora)).toBe(false);
  });
  it("si el cliente nunca escribió, no", () => {
    expect(dentroDeVentana(null, ahora)).toBe(false);
  });
});

describe("textos", () => {
  const aviso = {
    reservaId: ID, nombreCliente: "Andrés Pérez", nombreBarberia: "Barbería Demo", direccion: null,
    servicio: "Corte", barbero: "Mateo", fechaTexto: "martes 15 de diciembre", horaTexto: "10:00", precioTexto: "Bs 45",
  };
  it("la fecha sale en español y en la hora de Bolivia", () => {
    // 03:30 UTC del 16 = 23:30 del 15 en La Paz
    expect(fechaParaMensaje(new Date("2026-12-16T03:30:00Z"), "America/La_Paz")).toBe("martes 15 de diciembre");
  });
  it("la confirmación lleva los botones con el id de la reserva y títulos de máximo 20 caracteres", () => {
    const m = confirmacionReserva(aviso);
    expect(m.tipo).toBe("botones");
    if (m.tipo !== "botones") return;
    expect(m.botones.map((b) => b.id)).toEqual([`confirmar:${ID}`, `cancelar:${ID}`]);
    expect(m.botones.every((b) => b.titulo.length <= 20)).toBe(true);
    expect(m.cuerpo).toContain("Andrés!");
  });
  it("las plantillas reciben nombre, servicio, fecha y hora", () => {
    expect(parametrosPlantilla(aviso)).toEqual(["Andrés", "Corte con Mateo", "martes 15 de diciembre", "10:00"]);
  });
});
