import { describe, expect, it } from "vitest";
import { esCierreCorto, esDespedida, textoDespedida, yaSeDespidio } from "../../../src/domain/guion-bot/despedida.js";

describe("despedida del cliente", () => {
  it("reconoce agradecimientos y despedidas, aunque traigan un elogio o un emoji", () => {
    for (const t of ["Gracias, son muy chéveres", "muchas gracias!!", "Mil gracias, quedó bacán el corte 🔥", "chau, nos vemos",
      "Gracias hermano, bendiciones 🙏", "ok gracias", "Gracias a ustedes, hasta la próxima", "graciasss"]) {
      expect(esDespedida(t), t).toBe(true);
    }
  });

  it("no confunde con una despedida lo que pide, pregunta o reclama algo", () => {
    for (const t of ["gracias, ¿mañana hay hora?", "gracias, quiero reservar otra cita", "gracias pero me cobraron de más",
      "gracias, cuánto cuesta la barba", "gracias, dónde queda el local", "hola", "buenas noches", "ok"]) {
      expect(esDespedida(t), t).toBe(false);
    }
  });

  it("un «ok», «igualmente», un emoji o un «jaja» son cierres cortos; una pregunta no", () => {
    for (const t of ["ok", "Igualmente", "👍", "jajaja", "listo, saludos", "tú también"]) expect(esCierreCorto(t), t).toBe(true);
    for (const t of ["ok?", "quiero otra cita", "a qué hora abren"]) expect(esCierreCorto(t), t).toBe(false);
  });

  it("se despide según la hora del local y con el primer nombre", () => {
    const zona = "America/La_Paz";
    expect(textoDespedida("Juan Pérez", new Date("2027-01-01T13:00:00Z"), zona)).toBe("¡Gracias a ti, Juan! Que tengas un buen día. 👋");
    expect(textoDespedida(null, new Date("2027-01-01T19:00:00Z"), zona)).toBe("¡Gracias a ti! Que tengas una linda tarde. 👋");
    expect(textoDespedida("Ana", new Date("2027-01-02T02:00:00Z"), zona)).toBe("¡Gracias a ti, Ana! Que tengas una buena noche. 👋");
  });

  it("el silencio dura 12 horas desde la despedida", () => {
    const en = "2027-01-01T02:00:00.000Z";
    expect(yaSeDespidio(en, new Date("2027-01-01T13:59:00Z"))).toBe(true);
    expect(yaSeDespidio(en, new Date("2027-01-01T14:00:00Z"))).toBe(false);
    expect(yaSeDespidio(undefined, new Date())).toBe(false);
  });
});
