import { describe, expect, it } from "vitest";
import {
  CONTENIDO_VACIO, GUION_BASE, VARIABLES_GUION, detectarSituacion, leerContenido, preguntaPropia, renderizar, resolverGuion, revisarTexto,
} from "../../../src/domain/guion-bot/guion.js";

const guion = resolverGuion(CONTENIDO_VACIO);

describe("guion general del bot", () => {
  it("cada frase de ejemplo llega a su situación", () => {
    const fallas: string[] = [];
    for (const s of GUION_BASE.filter((x) => !x.motor && !x.soloBoton && !x.equipo)) {
      for (const frase of s.frases) {
        const detectada = detectarSituacion(frase, guion);
        if (detectada?.id !== s.id && !(s.id === "volver")) fallas.push(`${s.id}: «${frase}» -> ${detectada?.id ?? "nada"}`);
      }
    }
    expect(fallas).toEqual([]);
  });

  it("entiende cómo preguntan de verdad por el horario del local", () => {
    for (const frase of ["que hora tiene atencion ?", "cules son los horarios", "cuales son sus horarios de atencion", "a que hora atienden",
      "en que horario abren", "que horas de atencion tienen", "que dias atienden"]) {
      expect(detectarSituacion(frase, guion)?.id ?? null, frase).toBe("horario_local");
    }
  });

  it("no roba las preguntas que resuelve el motor de citas", () => {
    for (const frase of ["quiero una cita", "que servicios tienen", "cuanto cuesta el degradado", "quiero cancelar mi cita", "tengo cita",
      "puedo cambiar la hora", "quienes atienden", "hay espacio hoy en la tarde", "reservar", "con diego manana a las 10", "cual es el mas barato"]) {
      expect(detectarSituacion(frase, guion)?.id ?? null, frase).toBeNull();
    }
  });

  it("los textos solo usan variables que existen y botones de hasta 20 letras", () => {
    for (const s of GUION_BASE) {
      for (const v of s.variantes) {
        expect(revisarTexto(s, v.texto), `${s.id}/${v.id}`).toEqual([]);
        if (v.pie) expect(revisarTexto(s, v.pie), `${s.id}/${v.id} pie`).toEqual([]);
        for (const b of v.botones) expect(b.titulo.length, b.titulo).toBeLessThanOrEqual(20);
        expect(v.botones.length).toBeLessThanOrEqual(3);
        if (v.enlace) expect(v.enlace.titulo.length).toBeLessThanOrEqual(20);
      }
      for (const variable of s.variables) expect(VARIABLES_GUION).toHaveProperty(variable);
    }
  });

  it("aplica los cambios del superadmin sin tocar los ids de los botones", () => {
    const contenido = leerContenido({ situaciones: { pagos: { variantes: { acepta: { texto: "Pagas con {pagos.lista}.", botones: ["Reservar ya"] } } },
      parqueo: { activa: false }, inventada: { activa: false } } });
    const g = resolverGuion(contenido);
    const pagos = g.find((s) => s.id === "pagos")!.variantes.find((v) => v.id === "acepta")!;
    expect(pagos.texto).toBe("Pagas con {pagos.lista}.");
    expect(pagos.botones[0]).toEqual({ id: "m:web", titulo: "Reservar ya" });
    expect(detectarSituacion("hay parqueo", g)).toBeNull();
  });

  it("las frases que agrega el superadmin también detectan", () => {
    const g = resolverGuion({ situaciones: { pagos: { frasesExtra: ["se puede con tigo money"] } } });
    expect(detectarSituacion("Se puede con Tigo Money?", g)?.id).toBe("pagos");
  });

  it("renderiza y reporta variables vacías", () => {
    expect(renderizar("Hola{cliente}, abrimos {horario.proxima}.", { cliente: ", Ana", "horario.proxima": "mañana a las 09:00" }))
      .toEqual({ texto: "Hola, Ana, abrimos mañana a las 09:00.", vacias: [] });
    expect(renderizar("Aceptamos *{pagos.lista}*.", {}).vacias).toEqual(["pagos.lista"]);
    expect(renderizar("Hola{cliente}!", {}).texto).toBe("Hola!");
  });

  it("encuentra preguntas propias de la barbería", () => {
    const p = [{ pregunta: "¿Venden productos?", frases: ["venden cera", "tienen pomada"], respuesta: "Sí" }];
    expect(preguntaPropia("venden productos?", p)?.respuesta).toBe("Sí");
    expect(preguntaPropia("ustedes tienen pomada para el pelo", p)?.respuesta).toBe("Sí");
    expect(preguntaPropia("hola", p)).toBeNull();
  });
});

describe("frases que se cruzan entre situaciones", () => {
  it.each([
    ["cuantos sellos tengo en mi tarjeta", "sellos"],
    ["aceptan pago con tarjeta?", "pagos"],
    ["abren hoy?", "horario_local"],
    ["el domingo atienden?", "horario_dia"],
    ["se me quedo la billetera ayer", "olvido"],
    ["me quedo muy mal el degradado", "queja"],
    ["quiero hablar con mi barbero", "persona"],
    ["voy a llegar 10 minutos tarde", "llego_tarde"],
    ["somos dos, hay campo?", "varias_personas"],
  ])("«%s» -> %s", (frase, id) => {
    expect(detectarSituacion(frase, guion)?.id).toBe(id);
  });
});
