import { describe, expect, it } from "vitest";
import { CitaRapidaChat } from "../../../src/application/bot-whatsapp/casos/cita-rapida-chat.js";
import type { MensajeEntrante } from "../../../src/application/bot-whatsapp/mensajes/mensaje-entrante.js";
import type { MensajeSaliente } from "../../../src/application/bot-whatsapp/mensajes/mensaje-saliente.js";
import type { BarberiaMensajeria } from "../../../src/application/bot-whatsapp/puertos/directorio-barberias.js";
import type { DatosCitaRapida } from "../../../src/application/caja/casos/registrar-cita-rapida.js";
import { ErrorConflicto } from "../../../src/domain/compartido/error-dominio.js";
import { normalizarFrase } from "../../../src/domain/guion-bot/guion.js";
import { leerCitaRapida, leerMonto, pideCitaRapida } from "../../../src/domain/guion-bot/cita-rapida-chat.js";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const CORTE = id(1), BARBA = id(2), CORTE_BARBA = id(3), DIEGO = id(11), MATEO = id(12);
const servicios = [
  { id: CORTE, nombre: "Corte", duracionMin: 30, precioCentavos: 3500 },
  { id: BARBA, nombre: "Barba", duracionMin: 20, precioCentavos: 2000 },
  { id: CORTE_BARBA, nombre: "Corte y barba", duracionMin: 50, precioCentavos: 5000 },
];
const barberos = [{ id: DIEGO, nombre: "Diego Rojas" }, { id: MATEO, nombre: "Mateo" }];
const leer = (t: string) => leerCitaRapida(normalizarFrase(t), servicios, barberos);

describe("leer una cita rápida", () => {
  it("entiende servicio, monto y barbero en cualquier orden", () => {
    expect(leer("Registra un corte de 30 bolivianos hecho por Diego")).toEqual({ servicioId: CORTE, montoCentavos: 3000, barberoId: DIEGO });
    expect(leer("anota: Mateo, Bs 45, corte y barba")).toEqual({ servicioId: CORTE_BARBA, montoCentavos: 4500, barberoId: MATEO });
    expect(leer("quiero registrar una cita rápida")).toEqual({});
    expect(leer("un servicio de 30 bs de diego")).toEqual({ montoCentavos: 3000, barberoId: DIEGO });
  });

  it("el monto: con moneda, decimales o un número solo; nunca una hora", () => {
    expect(leerMonto("35,50 bs")).toBe(3550);
    expect(leerMonto("40")).toBe(4000);
    expect(leerMonto("corte a las 9:30")).toBeNull();
    expect(leerMonto("2 cortes de 30")).toBeNull();
    expect(leerMonto("2 cortes de 30 bs")).toBe(3000);
  });

  it("solo arranca si se pide", () => {
    expect(pideCitaRapida(normalizarFrase("Quiero registrar una cita rápida"))).toBe(true);
    expect(pideCitaRapida(normalizarFrase("anota un corte"))).toBe(true);
    expect(pideCitaRapida(normalizarFrase("mis citas de hoy"))).toBe(false);
  });
});

describe("cita rápida por WhatsApp", () => {
  const barberia = { id: id(99), zonaHoraria: "America/La_Paz" } as BarberiaMensajeria;
  const clave = { barberiaId: barberia.id, phoneNumberId: "pn", destinatario: "+59170000001" };
  const ahora = new Date("2026-12-24T15:00:00Z");
  const armar = (telefonoDueno = "+59170000001") => {
    let enviados: string[] = [];
    const registradas: DatosCitaRapida[] = [];
    let n = 50;
    const chat = new CitaRapidaChat({
      casos: {
        opciones: async () => ({ moneda: "BOB", servicios, barberos }),
        registrar: async (_b, datos) => {
          if (registradas.some((r) => r.reservaId === datos.reservaId)) throw new ErrorConflicto("ya");
          registradas.push(datos);
          return { reservaId: datos.reservaId!, servicio: "Corte", barbero: "Diego Rojas", cobradoTexto: "Bs 30", comisionCentavos: 1200, comisionTexto: "Bs 12", porcentajeComision: 40, enCaja: false };
        },
      },
      directorio: { telefonoDueno: async () => telefonoDueno },
      registro: { botonesEnviados: async () => enviados },
      ids: { nuevo: () => id(n++) },
    });
    const decir = async (texto: string | { boton: string }) => {
      const m = { telefono: "+59170000001", recibidoEn: ahora, tipo: typeof texto === "string" ? "texto" : "boton",
        ...(typeof texto === "string" ? { texto } : { botonId: texto.boton }) } as MensajeEntrante;
      const r = await chat.atender(barberia, m, clave, ahora);
      enviados = r?.tipo === "botones" ? r.botones.map((b) => b.id) : r?.tipo === "lista" ? r.secciones.flatMap((s) => s.filas.map((f) => f.id)) : [];
      return r;
    };
    return { decir, registradas };
  };
  const opciones = (r: MensajeSaliente | null) =>
    r?.tipo === "botones" ? r.botones : r?.tipo === "lista" ? r.secciones.flatMap((s) => s.filas) : [];
  const tocar = (r: MensajeSaliente | null, titulo: string | RegExp) => ({ boton: opciones(r).find((o) => (typeof titulo === "string" ? o.titulo === titulo : titulo.test(o.titulo)))!.id });

  it("pregunta en orden servicio, monto y barbero, y registra al confirmar una sola vez", async () => {
    const { decir, registradas } = armar();
    const r1 = await decir("quiero registrar una cita rápida");
    expect(r1).toMatchObject({ tipo: "lista", cuerpo: expect.stringMatching(/Qué servicio/) });
    const r2 = await decir(tocar(r1, "Corte"));
    expect(r2).toMatchObject({ tipo: "botones", cuerpo: expect.stringMatching(/Cuánto pagó/) });
    expect(opciones(r2).map((b) => b.titulo.replace(/\s/g, " "))).toEqual(["Bs 35", "Cancelar"]);
    // El monto se escribe: se junta con lo que ya se sabía.
    const r3 = await decir("30");
    expect(r3).toMatchObject({ tipo: "lista", cuerpo: expect.stringMatching(/Corte\* · Bs\s30\. ¿Qué barbero/) });
    const r4 = await decir(tocar(r3, "Diego Rojas"));
    expect(r4).toMatchObject({ tipo: "botones", cuerpo: expect.stringMatching(/Servicio: \*Corte\*[\s\S]*Monto: \*Bs\s30\*[\s\S]*Barbero: \*Diego Rojas\*/) });
    const registrar = tocar(r4, "Registrar");
    expect(await decir(registrar)).toMatchObject({ tipo: "texto", texto: expect.stringMatching(/Registrado[\s\S]*Bs\s12[\s\S]*próxima que abras/) });
    expect(registradas).toEqual([{ servicioId: CORTE, barberoId: DIEGO, montoCentavos: 3000, reservaId: id(50) }]);
    expect(await decir(registrar)).toMatchObject({ texto: "Esa cita rápida ya estaba registrada." });
    expect(registradas).toHaveLength(1);
  });

  it("todo en un mensaje va directo a confirmar, y se puede corregir escribiendo", async () => {
    const { decir } = armar();
    const r1 = await decir("registra un corte de 30 bs de Mateo");
    expect(r1).toMatchObject({ tipo: "botones", cuerpo: expect.stringMatching(/Bs\s30[\s\S]*Mateo/) });
    const r2 = await decir("no, fueron 40");
    expect(r2).toMatchObject({ tipo: "botones", cuerpo: expect.stringMatching(/Bs\s40[\s\S]*Mateo/) });
  });

  it("solo el dueño; lo demás no lo toma, y Cancelar no registra", async () => {
    expect(await armar("+59179999999").decir("registra un corte de 30 de Diego")).toBeNull();
    const { decir, registradas } = armar();
    expect(await decir("mis citas de hoy")).toBeNull();
    const r = await decir("anota un corte de Diego");
    expect(await decir(tocar(r, "Cancelar"))).toEqual({ tipo: "texto", texto: "Listo, no registré nada." });
    // Después de cancelar ya no hay nada pendiente.
    expect(await decir("30")).toBeNull();
    expect(registradas).toHaveLength(0);
  });
});
