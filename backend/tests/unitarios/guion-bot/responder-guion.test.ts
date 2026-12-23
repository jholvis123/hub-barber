import { describe, expect, it } from "vitest";
import { leerFicha } from "../../../src/domain/guion-bot/ficha-bot.js";
import { CONTENIDO_VACIO } from "../../../src/domain/guion-bot/guion.js";
import { ResponderGuion, type FuentesGuion, type Hueco } from "../../../src/application/bot-whatsapp/casos/responder-guion.js";
import { AJUSTES_WHATSAPP } from "../../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import type { BarberiaPublicaDto } from "../../../src/application/barberias/dto/barberia-publica.dto.js";

const semana = { abre: "09:00", cierra: "20:00" };
const barberia = {
  id: "b1", slug: "filo", nombre: "Filo Barber Club", direccion: "Av. Arce 2345", referencias: "Frente a la Plaza Colón.", ubicacion: { lat: -16.5, lng: -68.12 }, fotoEntradaUrl: null,
  whatsappNumero: null, zonaHoraria: "America/La_Paz", moneda: "BOB", tema: { id: "base", marca: {} }, pasosReserva: [], estiloServicios: "desplegable",
  estiloBarberos: "clasico",
  barberos: [{ id: "d", nombre: "Diego", especialidad: null, fotoUrl: null, fotoCuerpoUrl: null, servicioIds: ["s1"] },
    { id: "k", nombre: "Kevin", especialidad: null, fotoUrl: null, fotoCuerpoUrl: null, servicioIds: ["s1"] }],
  servicios: [{ id: "s1", nombre: "Corte clásico", descripcion: null, precioCentavos: 5000, precioTexto: "Bs 50", duracionMin: 30, media: null }],
} as unknown as BarberiaPublicaDto;
const completa = leerFicha({
  horario: { lunes: semana, martes: semana, miercoles: semana, jueves: semana, viernes: semana, sabado: semana, domingo: null },
  pagos: { efectivo: true, qr: true, tarjeta: false, transferencia: true }, toleranciaMin: 10, sinCita: true, parqueo: "Hay parqueo en la esquina.",
  redes: { instagram: "@filo" }, adelanto: { pide: false },
});
// martes 22-12-2026 15:00 en La Paz
const ahora = new Date("2026-12-22T19:00:00Z");
const hueco: Hueco = { fecha: "2026-12-22", hora: "15:20", inicio: new Date("2026-12-22T19:20:00Z"), barberoId: "k", barbero: "Kevin" };

function fuentes(ficha = completa, extra: Partial<FuentesGuion> = {}): FuentesGuion {
  return {
    contenido: CONTENIDO_VACIO, contexto: { ficha, fotoLocal: "local.jpg", fotosTrabajos: [], fotosBarbero: { k: "kevin.png" }, barberos: 2, sellos: true },
    citas: async () => [{ id: "r1", inicio: new Date("2026-12-22T19:30:00Z"), servicio: { nombre: "Corte clásico" }, barbero: { nombre: "Diego" } }],
    ultimaVisita: async () => ({ servicioId: "s1", servicio: "Corte clásico", barberoId: "k", barbero: "Kevin", en: new Date("2026-12-01") }),
    sellos: async () => null,
    huecos: async (_dias, todos) => todos ? [hueco, { ...hueco, barberoId: "d", barbero: "Diego" }] : [hueco],
    enlaceReserva: async (pre) => `https://web/filo?t=x${pre?.barberoId ? `&barbero=${pre.barberoId}` : ""}${pre?.servicioId ? `&servicio=${pre.servicioId}` : ""}`,
    ...extra,
  };
}
const r = new ResponderGuion();
const responder = (texto: string, f = fuentes(), extra = {}) =>
  r.responder({ barberia, ajustes: AJUSTES_WHATSAPP, ahora, nombre: "Ana Pérez", texto, fuentes: f, ...extra });

describe("responder con el guion", () => {
  it("horario: abierto hoy, con foto y botones", async () => {
    const s = await responder("a que hora cierran hoy?");
    expect(s).toMatchObject({ situacion: "horario_local", variante: "abierto", texto: "Hoy atendemos hasta las *20:00*.", vacias: [] });
    expect(s!.mensaje).toMatchObject({ tipo: "botones", imagen: { clave: "local.jpg" } });
  });

  it("domingo cerrado dice cuándo vuelve", async () => {
    const s = await responder("el domingo abren?");
    expect(s?.texto).toBe("El domingo no atendemos. Volvemos el lunes a las 09:00.");
  });

  it("dos temas en un mensaje: responde ambos juntos, con los botones de los dos", async () => {
    const s = await responder("a que hora cierran y aceptan qr?");
    expect(s?.situacion).toBe("horario_local");
    expect(s?.texto).toBe("Hoy atendemos hasta las *20:00*.\n\nSí. Aceptamos *QR, efectivo y transferencia*.");
    expect(s?.mensaje).toMatchObject({ tipo: "botones", imagen: { clave: "local.jpg" } });
    const ids = (s!.mensaje as { botones: { id: string }[] }).botones.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeLessThanOrEqual(3);
  });

  it("parqueo junto a la ubicación; una queja no se mezcla con otro tema", async () => {
    const s = await responder("donde estan? tienen parqueo?");
    expect(s?.texto).toContain("Hay parqueo en la esquina.");
    const queja = await responder("pesimo servicio, y aceptan qr?");
    expect(queja?.situacion).toBe("queja");
    expect(queja?.texto).not.toContain("Aceptamos");
  });

  it("pagos: acepta y no acepta", async () => {
    expect((await responder("aceptan qr?"))?.texto).toBe("Sí. Aceptamos *QR, efectivo y transferencia*.");
    expect((await responder("puedo pagar con tarjeta?"))?.variante).toBe("no_acepta");
  });

  it("sin dato nunca inventa: ofrece preguntar al equipo", async () => {
    const s = await responder("aceptan qr?", fuentes(leerFicha({})));
    expect(s?.variante).toBe("sin_dato");
    expect(s?.mensaje).toMatchObject({ tipo: "botones", botones: [{ id: "g:preguntar" }, { id: "g:cierre" }] });
  });

  it("turno ahorita con enlace al barbero libre", async () => {
    const s = await responder("hay turno ahorita?");
    expect(s?.variante).toBe("libre");
    expect(s?.mensaje).toMatchObject({ tipo: "enlace", url: "https://web/filo?t=x&barbero=k" });
  });

  it("llego tarde avisa al barbero de la cita de hoy", async () => {
    const s = await responder("voy a llegar 10 min tarde");
    expect(s).toMatchObject({ variante: "con_tolerancia", accion: "tarde", reservaId: "r1" });
    expect(s?.texto).toContain("hasta las *15:40*");
  });

  it("dos personas a la misma hora", async () => {
    expect((await responder("para mi y mi hijo"))?.texto).toContain("*Kevin y Diego*");
  });

  it("insulto: avisa una vez y luego calla", async () => {
    expect((await responder("sos un idiota"))?.variante).toBe("aviso");
    const segundo = await responder("idiota", fuentes(), { respeto: 1 });
    expect(segundo).toMatchObject({ variante: "silencio", accion: "silencio", mensaje: null });
  });

  it("cliente que vuelve solo al empezar la conversación", async () => {
    expect(await responder("hola")).toBeNull();
    const s = await responder("hola", fuentes(), { nueva: true });
    expect(s?.texto).toBe("¡Hola de nuevo, Ana! La última vez te hiciste *Corte clásico* con *Kevin*. ¿Lo de siempre?");
    const siempre = await r.responder({ barberia, ajustes: AJUSTES_WHATSAPP, ahora, nombre: null, texto: null, botonId: "g:lo_de_siempre", fuentes: fuentes() });
    expect(siempre?.mensaje).toMatchObject({ tipo: "enlace", url: "https://web/filo?t=x&barbero=k&servicio=s1" });
  });

  it("audio y foto", async () => {
    const audio = await r.responder({ barberia, ajustes: AJUSTES_WHATSAPP, ahora, nombre: null, texto: null, noTexto: "audio", fuentes: fuentes() });
    expect(audio?.texto).toContain("no puedo escuchar audios");
    const foto = await r.responder({ barberia, ajustes: AJUSTES_WHATSAPP, ahora, nombre: null, texto: null, noTexto: "imagen", fuentes: fuentes() });
    expect(foto).toMatchObject({ variante: "guardada", accion: "guardar-foto", reservaId: "r1" });
  });

  it("ubicación: abre la página «Cómo llegar» de la web, la misma que se ve al reservar", async () => {
    const web = { ...fuentes(), enlaceComoLlegar: "https://web/filo/como-llegar" };
    for (const frase of ["donde estan?", "cual es su ubicacion ?"]) {
      expect((await responder(frase, web))?.mensaje, frase).toMatchObject({ tipo: "enlace", textoBoton: "Ver cómo llegar",
        url: "https://web/filo/como-llegar", cuerpo: expect.stringContaining("la ruta hasta la puerta") });
    }
    // Dirección y referencias salen de la tarjeta Ubicación de la barbería, no de la ficha del bot.
    expect((await responder("donde estan?", web))?.mensaje).toMatchObject({ cuerpo: expect.stringContaining("*Av. Arce 2345*\nFrente a la Plaza Colón.") });
    expect((await responder("que hay cerca?", web))?.texto).toContain("Frente a la Plaza Colón.");
    // Sin la web (vista previa del panel), el botón todavía lleva al mapa.
    expect((await responder("donde estan?"))?.mensaje).toMatchObject({ url: "https://www.google.com/maps/search/?api=1&query=-16.5,-68.12" });
  });

  it("pregunta propia de la barbería", async () => {
    const ficha = leerFicha({ preguntas: [{ pregunta: "¿Venden productos?", frases: ["venden cera"], respuesta: "Sí, cera y aceite para barba." }] });
    expect((await responder("venden cera?", fuentes(ficha)))?.texto).toBe("Sí, cera y aceite para barba.");
  });

  it("funciones apagadas cambian los botones", async () => {
    const ajustes = { ...AJUSTES_WHATSAPP, funciones: { ...AJUSTES_WHATSAPP.funciones, reservas: false, servicios: false } };
    const s = await r.responder({ barberia, ajustes, ahora, nombre: null, texto: "aceptan qr", fuentes: fuentes() });
    expect(s?.mensaje).toMatchObject({ botones: [{ id: "m:web" }] });
  });
});
